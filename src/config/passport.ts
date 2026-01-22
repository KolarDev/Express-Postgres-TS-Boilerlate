import passport from 'passport';
import { Strategy as GoogleStrategy } from 'passport-google-oauth20';
import { prisma } from '../lib/prisma';
import { config } from './envSchema';

passport.use(new GoogleStrategy({
    clientID: config.GOOGLE_CLIENT_ID!,
    clientSecret: config.GOOGLE_CLIENT_SECRET!,
    callbackURL: config.GOOGLE_CALLBACK_URL!,
  },
  async (accessToken, refreshToken, profile, done) => {
    try {
      const googleId = profile.id;
      const email = profile.emails![0]!.value;
      const firstName = profile.name!.givenName;
      const lastName = profile.name!.familyName;
    
      // 1. Check if user already exists by googleId (done above)
      let user = await prisma.user.findUnique({ where: { googleId } });

      if (!user) {
        // 2. Check if a user with this email already exists
        user = await prisma.user.findUnique({ where: { email } });

        if (user) {
          // If a user with this email exists but has no googleId, 
          // we link the Google account to the existing local account.
          // This allows them to sign in with Google next time.
          user = await prisma.user.update({
            where: { email },
            data: { googleId },
          });
        } 
        
        else {
          // 3. Create a new user (since no account exists by Google ID or Email)
          user = await prisma.user.create({
            data: { 
              googleId, 
              email, 
              first_name: firstName || '', 
              last_name: lastName || '',
              role: 'USER'
            },
          });
        }
      }
      return done(null, user as unknown as Express.User); 
    } catch (error) {
      return done(error as Error, undefined);
    }
}
));

// // Session handling (simplistic):
// passport.serializeUser((user: any, done) => done(null, user.id));
// passport.deserializeUser(async (id: number, done) => {
//   try {
//     const user = await prisma.user.findUnique({ where: { id } });
//     done(null, user);
//   } catch (error) {
//     done(error as Error, undefined);
//   }
// });