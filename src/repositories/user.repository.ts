import { PrismaClient, User } from '@prisma/client';
import { prisma } from '../lib/prisma'; 
import { RegisterRequest } from '../dtos/auth.types'; 

// Define an interface for the repository to enable easy mocking in tests
export interface IUserRepository {
    findByEmail(email: string): Promise<User | null>;
    findById(id: number): Promise<User | null>;
    create(data: RegisterRequest, passwordHash: string): Promise<User>;
    update(id: number, data: Partial<User>): Promise<User>;
}

export class UserRepository implements IUserRepository {
    private prisma: typeof prisma = prisma;

    async findByEmail(email: string): Promise<User | null> {
        return this.prisma.user.findUnique({
            where: { email },
        });
    }

    async findById(id: number): Promise<User | null> {
        return this.prisma.user.findUnique({
            where: { id },
        });
    }

    async create(data: RegisterRequest, passwordHash: string): Promise<User> {
        return this.prisma.user.create({
            data: {
                email: data.email,
                password: passwordHash,
                first_name: data.firstName,
                last_name: data.lastName,
                role: 'USER', 
            },
        });
    }
    
    // Generic update method to handle changes like tokenIssuedAt or isActive
    async update(id: number, data: Partial<User>): Promise<User> {
        return this.prisma.user.update({
            where: { id },
            data,
        });
    }
}