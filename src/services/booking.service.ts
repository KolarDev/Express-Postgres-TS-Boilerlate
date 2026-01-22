import { IBookingRepository, BookingRepository } from '../repositories/booking.repository';
import { ITripRepository, TripRepository } from '../repositories/operational.repository';
import { PaymentRepository } from '../repositories/payment.repository';
import { CreateBookingDTO } from '../dtos/booking.dto';
import AppError from '../utils/appError';
import { BookingStatus } from '@prisma/client';
import { generateReference } from '../utils/referenceGenerator';
import { PaymentService } from './payment.service';

export class BookingService {
    private bookingRepository: IBookingRepository;
    private tripRepository: ITripRepository;
    private paymentService: PaymentService;

    constructor(
        bookingRepository: IBookingRepository,
        tripRepository: ITripRepository
    ) {
        this.bookingRepository = bookingRepository;
        this.tripRepository = tripRepository;
        // Injecting the repository into the payment service
        this.paymentService = new PaymentService(new PaymentRepository());
    }

    async createBooking(data: CreateBookingDTO) {
        // 1. Fetch Trip details including vehicle and existing bookings
        const trip = await this.tripRepository.findById(data.tripId);
        if (!trip) throw new AppError("Trip not found", 404);
        
        // 2. Validate Trip Status
        if (trip.status !== 'ACTIVE') {
            throw new AppError("This trip is no longer open for booking", 400);
        }

        // 3. Check Seat Availability
        const alreadyBookedSeats = (trip as any).bookings
            ?.filter((b: any) => b.status !== 'CANCELLED')
            .flatMap((b: any) => b.seatNumbers) || [];

        const isAnySeatTaken = data.seatNumbers.some(seat => alreadyBookedSeats.includes(seat));
        if (isAnySeatTaken) {
            throw new AppError("One or more selected seats are already booked", 400);
        }

        // 4. Check Vehicle Capacity
        if (alreadyBookedSeats.length + data.seatNumbers.length > (trip as any).vehicle.capacity) {
            throw new AppError("Not enough remaining capacity on this vehicle", 400);
        }

        // 5. Calculate Final Price
        const finalPrice = trip.basePrice * data.seatNumbers.length;

        // 6. Prepare Booking Data
        const bookingData = {
            userId: data.userId,
            tripId: data.tripId,
            departureStopName: data.departureStopName,
            destinationStopName: data.destinationStopName,
            seatNumbers: data.seatNumbers,
            numberOfSeats: data.seatNumbers.length,
            finalPrice,
            bookingReference: `WACA-${generateReference().toUpperCase()}`,
            status: BookingStatus.PENDING
        };

        // 7. Save Booking to DB
        // Ensure your repository returns the user email for Paystack
        const newBooking = await this.bookingRepository.create(bookingData);

        // 8. Initialize Paystack Payment
        // We assume the repository 'create' includes the user object with an email
        const userEmail = (newBooking as any).user?.email;
        if (!userEmail) {
            throw new AppError("User email not found. Cannot initialize payment.", 400);
        }

        const { paystackData, paymentInstance } = await this.paymentService.initializeTransaction(
            userEmail,
            newBooking.finalPrice,
            newBooking.id
        );

        // 9. Return everything for the Controller
        return {
            booking: newBooking,
            payment: paymentInstance, // This is your DB record
            paymentUrl: paystackData.authorization_url,
            paymentReference: paystackData.reference
        };
    }

    async getAllBookings(filters: any) {
        return this.bookingRepository.findAll(filters);
    }

    async getBookingById(id: number) {
        const booking = await this.bookingRepository.findById(id);
        if (!booking) throw new AppError("Booking not found", 404);
        return booking;
    }

    async cancelBooking(id: number, userId: number) {
        const booking = await this.bookingRepository.findById(id);
        if (!booking) throw new AppError("Booking not found", 404);
        
        if (booking.userId !== userId) throw new AppError("Unauthorized", 403);
        if (booking.status === 'CANCELLED') throw new AppError("Booking is already cancelled", 400);
        
        const trip = await this.tripRepository.findById(booking.tripId);
        // if (trip?.status === 'ACTIVE' || trip?.status === 'COMPLETED') {
        //     throw new AppError("Cannot cancel a booking for a trip that is already in progress or completed", 400);
        // }

        return this.bookingRepository.updateStatus(id, BookingStatus.CANCELLED);
    }

    async getSeatAvailability(tripId: number) {
        const trip = await this.tripRepository.findById(tripId);
        if (!trip) throw new AppError("Trip not found", 404);

        const occupiedSeats = (trip as any).bookings
            ?.filter((b: any) => b.status !== 'CANCELLED')
            .flatMap((b: any) => b.seatNumbers) || [];

        const totalCapacity = (trip as any).vehicle.capacity;
        const availableCount = totalCapacity - occupiedSeats.length;

        return {
            tripId,
            totalCapacity,
            availableCount,
            occupiedSeats,
            isFull: availableCount <= 0
        };
    }
}

export default new BookingService(new BookingRepository(), new TripRepository());