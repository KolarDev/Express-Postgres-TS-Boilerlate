import AppError from '../utils/appError';
import { 
    ITerminalRepository, TerminalRepository, 
    IVehicleRepository, VehicleRepository, 
    ITripRepository, TripRepository 
} from '../repositories/operational.repository';
import { 
    CreateTerminalDTO, UpdateTerminalDTO, 
    CreateVehicleDTO, UpdateVehicleDTO,
    CreateTripDTO, UpdateTripDTO,
    RouteStopInput
} from '../dtos/operational.dto';
import { Trip, TripStatus } from '@prisma/client';

// --- OperationalService Class ---
export class OperationalService {

    private terminalRepository: ITerminalRepository;
    private vehicleRepository: IVehicleRepository;
    private tripRepository: ITripRepository;

    constructor(
        terminalRepository: ITerminalRepository, 
        vehicleRepository: IVehicleRepository, 
        tripRepository: ITripRepository
    ) {
        this.terminalRepository = terminalRepository;
        this.vehicleRepository = vehicleRepository;
        this.tripRepository = tripRepository;
    }

    // --- TERMINAL LOGIC ---

    async createTerminal(data: CreateTerminalDTO) {
        // Basic validation: Check if opening time is before closing time
        if (data.openingTime >= data.closingTime) {
            throw new AppError("Opening time must be before closing time.", 400);
        }
        return this.terminalRepository.create(data);
    }

    async getAllTerminals() {
        const terminals = await this.terminalRepository.findAll();
        
        // Map the results to make the count easier for the frontend to read
        return terminals.map(terminal => ({
            ...terminal,
            vehicle_count: terminal._count?.vehicles || 0,
            _count: undefined // Optionally remove the raw prisma count object
        }));
    }

    async getTerminalById(id: number) {
        const terminal = await this.terminalRepository.findById(id);
        if (!terminal) {
            throw new AppError(`Terminal with ID ${id} not found.`, 404);
        }
        return terminal;
    }

    async updateTerminal(id: number, data: UpdateTerminalDTO) {
        // Add more complex validation here if needed
        return this.terminalRepository.update(id, data);
    }

    async deleteTerminal(id: number) {
        // 1. Fetch the terminal including its vehicles and their trips
        // We use findById from terminalRepository which should now 'include' vehicles
        const terminal = await this.terminalRepository.findById(id);

        if (!terminal) {
            throw new AppError("Terminal not found", 404);
        }

        // 2. Check if vehicles are still assigned to this Hub
        if (terminal.vehicles && terminal.vehicles.length > 0) {
            // 3. Drill down: Are any of these vehicles currently on active trips?
            // This prevents deleting a hub while its fleet is out on the road.
            const activeFleet = terminal.vehicles.filter(vehicle => 
                vehicle.trips?.some((trip: Trip) => 
                    trip.status === 'ACTIVE' || trip.status === 'SCHEDULED'
                )
            );

            if (activeFleet.length > 0) {
                throw new AppError(
                    `Cannot delete terminal. ${activeFleet.length} assigned vehicles have active or scheduled trips.`, 
                    400
                );
            }
        }

        // 5. If it passes all checks, proceed with deletion
        return this.terminalRepository.delete(id);
}


    // --- VEHICLE LOGIC ---

    async createVehicle(terminalId: number, data: CreateVehicleDTO) {
        // 1. Verify Terminal exists
        const terminal = await this.terminalRepository.findById(terminalId);
        if (!terminal) {
            throw new AppError(`Terminal with ID ${terminalId} not found.`, 404);
        }

        // 2. Optimized Duplicate Check: 
        // Check if THIS license plate already exists in THIS specific terminal
        const existingVehicle = await this.vehicleRepository.findByLicenseAndTerminal(
            data.licensePlate, 
            terminalId
        );

        if (existingVehicle) {
            throw new AppError(
                `Vehicle with license plate ${data.licensePlate} is already registered at this terminal.`, 
                409
            );
        }

        // 3. Create the vehicle linked to the terminal
        return this.vehicleRepository.create(data, terminalId);
    }

    // --- VEHICLE LOGIC ---

    async getAllVehicles(terminalId: number) {
        return this.vehicleRepository.findAllByTerminal(terminalId);
    }

    async getVehicleById(id: number, terminalId: number) {
        const vehicle = await this.vehicleRepository.findByIdAndTerminal(id, terminalId);
        if (!vehicle) {
            throw new AppError(`Vehicle not found in this terminal.`, 404);
        }
        return vehicle;
    }

    async updateVehicle(id: number, terminalId: number, data: UpdateVehicleDTO) {
        // First, ensure the vehicle exists in this terminal
        await this.getVehicleById(id, terminalId); 
        return this.vehicleRepository.update(id, data);
    }

    async deleteVehicle(id: number, terminalId: number) {
        const vehicle = await this.getVehicleById(id, terminalId);
        
        if (vehicle.trips && vehicle.trips.length > 0) {
            throw new AppError("Cannot delete vehicle with linked trips.", 400);
        }
        return this.vehicleRepository.delete(id);
    }

    // --- TRIP LOGIC (Refactored for Terminal -> Vehicle -> Trip -> RouteStops Flow) ---

    async createTrip(data: CreateTripDTO, routeStops: RouteStopInput[]) {
        // 1. Validation: Check if Vehicle exists
        // Now the Trip's Terminal/Hub is implicitly linked via this Vehicle
        const vehicle = await this.vehicleRepository.findById(data.vehicleId);
        if (!vehicle) {
            throw new AppError(`Vehicle with ID ${data.vehicleId} not found.`, 404);
        }

        // 2. Validation: Ensure the vehicle is capable
        if (vehicle.capacity < 1) {
            throw new AppError("The assigned vehicle has no seating capacity.", 400);
        }

        // 3. Validation: Route Stops Order (Must start at 1)
        const orderedStops = routeStops.sort((a, b) => a.stopOrder - b.stopOrder);
        
        if (orderedStops.length > 0 && orderedStops[0]!.stopOrder !== 1) {
            throw new AppError("Route stops must start with sequence order 1.", 400);
        }

        // 4. Final Repository Call
        // 'data' now contains strings for 'departure' and 'destination' instead of terminal IDs
        return this.tripRepository.create(data, orderedStops);
    }

    async getAllTrips(filters: any) {
        return this.tripRepository.findAll(filters);
    }

    async getTripById(id: number) {
        const trip = await this.tripRepository.findById(id);
        if (!trip) {
            throw new AppError(`Trip with ID ${id} not found.`, 404);
        }
        return trip;
    }

    async updateTrip(id: number, data: UpdateTripDTO, routeStops?: RouteStopInput[]) {
        // 1. Security: Block status updates here (must use /status endpoint)
        // if (data.status) {
        //     throw new AppError("Use the dedicated /status endpoint to change trip status.", 400);
        // }

        // 2. Business Logic: Block changing 'departure' after creation
        // Since 'departure' is the anchor for your route, changing it is like creating a new trip
        if (data.departure) { 
            throw new AppError("The trip's starting location cannot be changed after creation.", 400);
        }

        // 3. RouteStops Logic: If stops are provided, validate the new sequence
        if (routeStops && routeStops.length > 0) {
            const orderedStops = routeStops.sort((a, b) => a.stopOrder - b.stopOrder);
            if (orderedStops[0]!.stopOrder !== 1) {
                throw new AppError("Updated route stops must start with order 1.", 400);
            }
            return this.tripRepository.update(id, data, orderedStops);
        }
        
        return this.tripRepository.update(id, data);
    }

    async deleteTrip(id: number) {
        // 1. Check if trip exists
        const trip = await this.tripRepository.findById(id);
        if (!trip) throw new AppError("Trip not found", 404);

        // 2. Future Logic: Prevent deletion if active bookings exist
        // (We will add this once the Booking repository is ready)
        
        return this.tripRepository.delete(id);
    }

    async updateTripStatus(id: number, newStatus: TripStatus): Promise<Trip> {
        const trip = await this.tripRepository.findById(id);

        if (!trip) {
            throw new AppError(`Trip with ID ${id} not found.`, 404);
        }
        
        // Business Logic: prevent activating full/completed trips
        if (newStatus === TripStatus.ACTIVE && 
            (trip.status === TripStatus.FULL || trip.status === TripStatus.COMPLETED)) {
            throw new AppError(`Cannot activate a trip that is already ${trip.status}.`, 400);
        }

        // Prevent redundant database calls
        if (trip.status === newStatus) return trip;

        return this.tripRepository.updateStatus(id, newStatus);
    }
}


// 1. Create the Dependencies
const terminalRepository = new TerminalRepository();
const vehicleRepository = new VehicleRepository();
const tripRepository = new TripRepository();

// 2. Export the Singleton (The Service instance)
export default new OperationalService(terminalRepository, vehicleRepository, tripRepository);