
export interface UserResponseDTO {
    id: number;
    email: string;
    firstName?: string | null;
    lastName?: string | null;
    role: string;
    isActive: boolean;
    isVerified: boolean;
}