import { customAlphabet } from 'nanoid';

/**
 * Generates a random alphanumeric string for booking references.
 * We avoid ambiguous characters like I, L, 1, 0, O for better readability.
 */
export const generateReference = (length: number = 6): string => {
  const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  const nanoid = customAlphabet(alphabet, length);
  return nanoid();
};