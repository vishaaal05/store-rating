import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import dotenv from 'dotenv';
import rateLimit from 'express-rate-limit';
import authRoutes from './src/routes/authRoutes';
import adminRoutes from './src/routes/adminRoutes';
import storeRoutes from './src/routes/storeRoutes';
import { AppDataSource } from './src/config/database';

// Load environment variables
dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

// Security middleware
app.use(helmet());
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:3000',
  credentials: true
}));

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // limit each IP to 100 requests per windowMs
  message: 'Too many requests from this IP, please try again later.'
});
app.use(limiter);

// Body parsing middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({ status: 'OK', message: 'Server is running' });
});

// API routes
app.use('/api/auth', authRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/stores', storeRoutes);

// Error handling middleware
app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  console.error(err.stack);
  res.status(500).json({ error: 'Something went wrong!' });
});

// 404 handler
app.use('*', (req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

// Initialize database and start server
const startServer = async () => {
  try {
    await AppDataSource.initialize();
    console.log('Database connected successfully');
    
    // Create default admin user if it doesn't exist
    await createDefaultAdmin();
    
    app.listen(PORT, () => {
      console.log(`Server is running on port ${PORT}`);
    });
  } catch (error) {
    console.error('Error starting server:', error);
    process.exit(1);
  }
};

// Create default admin user
const createDefaultAdmin = async () => {
  try {
    const bcrypt = require('bcryptjs');
    const { User, UserRole } = require('./src/entities/User');
    const userRepository = AppDataSource.getRepository(User);
    
    const adminExists = await userRepository.findOne({
      where: { role: UserRole.ADMIN }
    });
    
    if (!adminExists) {
      const hashedPassword = await bcrypt.hash('Admin@123', 12);
      const admin = userRepository.create({
        name: 'System Administrator User',
        email: 'admin@storerating.com',
        address: 'System Administration Office, Main Building, City Center',
        password: hashedPassword,
        role: UserRole.ADMIN
      });
      
      await userRepository.save(admin);
      console.log('Default admin user created:');
      console.log('Email: admin@storerating.com');
      console.log('Password: Admin@123');
    }
  } catch (error) {
    console.error('Error creating default admin:', error);
  }
};

startServer();
