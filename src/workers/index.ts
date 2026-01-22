import { emailWorker } from "./email.worker";
// import { paymentWorker } from "./payment.worker";

export const allWorkers = [
  emailWorker,
  // paymentWorker, 
];

// This export is just a "trigger" to ensure the files are loaded
export const initWorkers = () => {
  console.log(`👷 ${allWorkers.length} Background Workers Initialized`);
};