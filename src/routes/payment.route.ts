import { Router } from 'express';
import { handlePaystackWebhook } from '../controllers/payment.controller';

const router = Router();

// Paystack will POST to: https://your-domain.com/api/payments/webhook
router.post('/webhook', handlePaystackWebhook);

export default router;