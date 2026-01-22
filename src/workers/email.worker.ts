import { Worker } from 'bullmq';
import { redisConfig } from '../config/redis.config';
import { redis } from '../lib/redis';
import { Email } from '../services/email.service';

export const emailWorker = new Worker(
  'email-queue', // Must match the Queue name exactly
  async (job) => {
    const { email, template, subject, user, extraData } = job.data;

    try {
        // Log based on the job type
        console.log(`📦 Processing ${job.name} for ${email}`);

        switch (job.name) {
            case 'send-otp-email':
                // Logic specific to OTP (e.g., passing OTP to the template)
                await new Email(email, { user, extraData }).send(template, subject);
                break;

            case 'send-welcome-email':
                await new Email(email, { user, extraData }).send(template, subject);
                break;

            default:
                console.warn(`❓ Unknown job name: ${job.name}`);
        }
    } catch (error: any) {
        console.error(`🔥 Email Service Error [${job.name}]: ${error.message}`);
        throw error;
    }
  },
  { connection: redis as any } // Ensure the connection uses the correct Redis instance
);

emailWorker.on('completed', (job) => {
  console.log(`✅ Job ${job.id} completed! Email sent to ${job.data.email}`);
});

emailWorker.on('failed', (job, err) => {
  console.error(`❌ Job ${job?.id} failed with error: ${err.message}`);
});