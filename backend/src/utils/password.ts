import bcrypt from 'bcryptjs';
import crypto from 'crypto';

export function isBcryptHash(value: string) {
    return value.startsWith('$2a$') ||
        value.startsWith('$2b$') ||
        value.startsWith('$2y$');
}

export async function verifyPassword(inputPassword: string, storedPassword: string) {
    if (isBcryptHash(storedPassword)) {
        return bcrypt.compare(inputPassword, storedPassword);
    }

    const inputBuffer = Buffer.from(inputPassword, 'utf8');
    const storedBuffer = Buffer.from(storedPassword, 'utf8');

    if (inputBuffer.length !== storedBuffer.length) {
        return false;
    }

    return crypto.timingSafeEqual(inputBuffer, storedBuffer);
}

export async function hashPassword(password: string) {
    return bcrypt.hash(password, 12);
}
