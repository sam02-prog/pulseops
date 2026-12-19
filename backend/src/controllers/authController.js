import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { User } from '../models/User.js';
import { env } from '../config/env.js';

const BCRYPT_ROUNDS = 10;

function signToken(user) {
  return jwt.sign({ sub: String(user._id), email: user.email }, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN,
  });
}

function publicUser(user) {
  return {
    id: String(user._id),
    name: user.name || '',
    email: user.email,
    createdAt: user.createdAt,
  };
}

export async function signup(req, res, next) {
  try {
    const { name, email, password } = req.validatedBody;

    const existing = await User.findOne({ email });
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists' });
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
    const user = await User.create({ name: name || '', email, passwordHash });

    res.status(201).json({ data: { token: signToken(user), user: publicUser(user) } });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ error: 'An account with this email already exists' });
    }
    return next(err);
  }
}

export async function login(req, res, next) {
  try {
    const { email, password } = req.validatedBody;

    const user = await User.findOne({ email }).select('+passwordHash');
    const valid = user ? await bcrypt.compare(password, user.passwordHash) : false;

    if (!user || !valid) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    res.json({ data: { token: signToken(user), user: publicUser(user) } });
  } catch (err) {
    next(err);
  }
}

export async function me(req, res, next) {
  try {
    const user = await User.findById(req.userId).lean();
    if (!user) return res.status(401).json({ error: 'Account no longer exists' });
    res.json({ data: publicUser(user) });
  } catch (err) {
    next(err);
  }
}
