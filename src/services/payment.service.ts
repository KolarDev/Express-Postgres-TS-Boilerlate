import axios from 'axios';
import AppError from '../utils/appError';
import { IPaymentRepository } from '../repositories/payment.repository';

export class PaymentService {
    private secretKey = process.env.PAYSTACK_SECRET_KEY;
    private paymentRepository: IPaymentRepository;

    constructor(paymentRepository: IPaymentRepository) {
        this.paymentRepository = paymentRepository;
    }

    async initializeTransaction(email: string, amount: number, bookingId: number) {
        try {
            const response = await axios.post(
                'https://api.paystack.co/transaction/initialize',
                {
                    email,
                    amount: amount * 100, // Paystack works in Kobo/Cents
                    callback_url: `${process.env.FRONTEND_URL}/payment/verify`,
                    metadata: { bookingId }
                },
                {
                    headers: {
                        Authorization: `Bearer ${this.secretKey}`,
                        'Content-Type': 'application/json'
                    }
                }
            );

            // Save the payment instance to our DB
            const paymentInstance = await this.paymentRepository.create({
                bookingId,
                amount,
                paymentGatewayRef: response.data.data.reference,
                paymentMethod: 'PAYSTACK',
                transactionStatus: 'PENDING'
            });

            return {
                paystackData: response.data.data, // authorization_url, access_code, reference
                paymentInstance // The record from our 'payments' table
            };
        } catch (error) {
            throw new AppError('Failed to initialize payment with Paystack', 500);
        }
    }
}