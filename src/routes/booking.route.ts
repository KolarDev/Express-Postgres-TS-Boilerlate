import { Router } from 'express';
import * as bookingController from '../controllers/booking.controller';
import * as dashboardController from '../controllers/dashboard.controller';
import { protect } from '../middlewares/auth.middleware';
import { validate } from '../middlewares/validate.middleware';
import { 
    createBookingSchema
} from '../schemas/booking.schema';

const router = Router();

// Protect all booking-related actions
router.use(protect);

router.post('/', validate(createBookingSchema), bookingController.createBooking);
router.get('/', bookingController.getAllBookings);

router.get('/my-history', bookingController.getMyBookings);
router.get('/summary', dashboardController.getDashboardSummary);

router.get('/:id', bookingController.getBooking);
router.patch('/:id/cancel', bookingController.cancelBooking);

// Endpoint for FE to fetch taken seats for a specific trip
router.get('/trip/:tripId/seats', bookingController.getTripSeatMap);

export default router;