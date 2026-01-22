import { Router } from 'express';
import { protect } from '../middlewares/auth.middleware';
import { restrictTo } from '../middlewares/auth.middleware';
import { validate } from '../middlewares/validate.middleware';
import { 
    createTerminal, getAllTerminals, getTerminal, updateTerminal, deleteTerminal,
    createVehicle, getAllVehicles, getVehicle, updateVehicle, deleteVehicle,
    createTrip, getAllTrips, getTrip, updateTrip, deleteTrip,
    updateTripStatus,
} from '../controllers/operational.controller';
import { 
    createTerminalSchema, updateTerminalSchema, 
    createVehicleSchema, updateVehicleSchema,
    createTripSchema, updateTripSchema, 
    updateTripStatusSchema
} from '../schemas/operational.schema';


const router: Router = Router();

router.get('/terminals', getAllTerminals);

// Apply protection and authorization middleware to all operational routes
router.use(protect); 
// router.use(restrictTo('ADMIN'));

// --- TERMINAL ROUTES ---

router.route('/terminals')
    .post(validate(createTerminalSchema), createTerminal)

router.route('/terminals/:id')
    .get(getTerminal)
    .patch(validate(updateTerminalSchema), updateTerminal)
    .delete(deleteTerminal);

// --- VEHICLE ROUTES ---

router.route('/terminals/:terminalId/vehicles')
    .post(validate(createVehicleSchema), createVehicle)
    .get(getAllVehicles);

router.route('/terminals/:terminalId/vehicles/:vehicleId')
    .get(getVehicle)
    .patch(validate(updateVehicleSchema), updateVehicle)
    .delete(deleteVehicle);

// --- TRIP ROUTES (Inventory) ---

router.route('/trips')
    .post(validate(createTripSchema), createTrip)
    .get(getAllTrips);

router.route('/trips/:id')
    .get(getTrip)
    .patch(validate(updateTripSchema), updateTrip)
    .delete(deleteTrip);

router
  .route('/trips/:id/status')
  .patch(validate(updateTripStatusSchema),updateTripStatus);

export default router;