import { JwtPayload } from "jsonwebtoken";
import { User as PrismaUser, UserRole } from '@prisma/client'; 

// comprehensive JWT payload type
type DecodedJwtUser = JwtPayload & { 
  id: number;
  email: string;
  role: UserRole;             
  isActive: boolean;          
  isVerified: boolean;        
  tokenIssuedAt: number;
};

declare global {
  namespace Express {
    // 1. Augment Express.User to be DecodedJwtUser.
    interface User extends DecodedJwtUser {}

    // 2. Ensure Request.user uses the merged Express.User type.
    interface Request {
      user?: User | Undefined;
    }
  }
}

// import { JwtPayload } from "jsonwebtoken";

// declare global {
//   namespace Express {
//     interface Request {
//       user?: JwtPayload & { id: number };
//     }
//   }
// }