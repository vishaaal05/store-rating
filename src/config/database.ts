import { DataSource } from 'typeorm';
import 'dotenv/config';
import { join } from 'path';
import { User } from '../entities/User';
import { Store } from '../entities/Store';
import { Rating } from '../entities/Rating';

const rootDir = __dirname;

export const AppDataSource = new DataSource({
  type: 'postgres',
  url: process.env.DATABASE_URL,
  synchronize: process.env.NODE_ENV === 'development',
  logging: process.env.NODE_ENV === 'development',
  entities: [User, Store, Rating],
  migrations: [join(__dirname, '../../src/migrations/*{.ts,.js}')],
  ssl: {
    rejectUnauthorized: false
  }
});