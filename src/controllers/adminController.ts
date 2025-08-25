import { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import { AppDataSource } from '../config/database';
import { User, UserRole } from '../entities/User';
import { Store } from '../entities/Store';
import { Rating } from '../entities/Rating';
import { AuthRequest } from '../middleware/auth';

export class AdminController {
  private userRepository = AppDataSource.getRepository(User);
  private storeRepository = AppDataSource.getRepository(Store);
  private ratingRepository = AppDataSource.getRepository(Rating);

  getDashboard = async (req: AuthRequest, res: Response) => {
    try {
      const totalUsers = await this.userRepository.count();
      const totalStores = await this.storeRepository.count();
      const totalRatings = await this.ratingRepository.count();

      res.json({
        totalUsers,
        totalStores,
        totalRatings
      });
    } catch (error) {
      res.status(500).json({ error: 'Internal server error' });
    }
  };

  createUser = async (req: AuthRequest, res: Response) => {
    try {
      const { name, email, address, password, role } = req.body;

      // Check if user already exists
      const existingUser = await this.userRepository.findOne({ where: { email } });
      if (existingUser) {
        return res.status(400).json({ error: 'User with this email already exists' });
      }

      // Hash password
      const hashedPassword = await bcrypt.hash(password, 12);

      // Create user
      const user = this.userRepository.create({
        name,
        email,
        address,
        password: hashedPassword,
        role
      });

      await this.userRepository.save(user);

      res.status(201).json({
        message: 'User created successfully',
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          address: user.address,
          role: user.role
        }
      });
    } catch (error) {
      res.status(500).json({ error: 'Internal server error' });
    }
  };

  createStore = async (req: AuthRequest, res: Response) => {
    try {
      const { name, email, address, ownerId } = req.body;

      // Check if owner exists and is a store owner
      const owner = await this.userRepository.findOne({ where: { id: ownerId, role: UserRole.STORE_OWNER } });
      if (!owner) {
        return res.status(400).json({ error: 'Invalid store owner ID' });
      }

      // Create store
      const store = this.storeRepository.create({
        name,
        email,
        address,
        ownerId
      });

      await this.storeRepository.save(store);

      res.status(201).json({
        message: 'Store created successfully',
        store: {
          id: store.id,
          name: store.name,
          email: store.email,
          address: store.address,
          ownerId: store.ownerId
        }
      });
    } catch (error) {
      res.status(500).json({ error: 'Internal server error' });
    }
  };

  getStores = async (req: AuthRequest, res: Response) => {
    try {
      const { page = 1, limit = 10, sortBy = 'name', sortOrder = 'ASC', search } = req.query;
      
      const queryBuilder = this.storeRepository
        .createQueryBuilder('store')
        .leftJoin('store.ratings', 'rating')
        .select([
          'store.id',
          'store.name',
          'store.email',
          'store.address',
          'AVG(rating.rating) as averageRating'
        ])
        .groupBy('store.id');

      // Apply search filters
      if (search) {
        queryBuilder.where(
          'store.name ILIKE :search OR store.email ILIKE :search OR store.address ILIKE :search',
          { search: `%${search}%` }
        );
      }

      // Apply sorting
      if (sortBy === 'rating') {
        queryBuilder.orderBy('averageRating', sortOrder as 'ASC' | 'DESC');
      } else {
        queryBuilder.orderBy(`store.${sortBy}`, sortOrder as 'ASC' | 'DESC');
      }

      // Apply pagination
      const offset = (Number(page) - 1) * Number(limit);
      queryBuilder.offset(offset).limit(Number(limit));

      const stores = await queryBuilder.getRawMany();
      const total = await this.storeRepository.count();

      res.json({
        stores: stores.map(store => ({
          ...store,
          rating: store.averageRating ? parseFloat(store.averageRating).toFixed(1) : '0.0'
        })),
        pagination: {
          page: Number(page),
          limit: Number(limit),
          total,
          pages: Math.ceil(total / Number(limit))
        }
      });
    } catch (error) {
      res.status(500).json({ error: 'Internal server error' });
    }
  };

  getUsers = async (req: AuthRequest, res: Response) => {
    try {
      const { page = 1, limit = 10, sortBy = 'name', sortOrder = 'ASC', search, role } = req.query;
      
      let queryBuilder = this.userRepository
        .createQueryBuilder('user')
        .select(['user.id', 'user.name', 'user.email', 'user.address', 'user.role']);

      // Apply role filter
      if (role && role !== 'all') {
        queryBuilder.where('user.role = :role', { role });
      }

      // Apply search filters
      if (search) {
        const searchCondition = role && role !== 'all' ? 'AND' : 'WHERE';
        queryBuilder.andWhere(
          'user.name ILIKE :search OR user.email ILIKE :search OR user.address ILIKE :search',
          { search: `%${search}%` }
        );
      }

      // Apply sorting
      queryBuilder.orderBy(`user.${sortBy}`, sortOrder as 'ASC' | 'DESC');

      // Apply pagination
      const offset = (Number(page) - 1) * Number(limit);
      queryBuilder.offset(offset).limit(Number(limit));

      const [users, total] = await queryBuilder.getManyAndCount();

      // For store owners, get their store ratings
      const usersWithRatings = await Promise.all(
        users.map(async (user) => {
          if (user.role === UserRole.STORE_OWNER) {
            const storeRating = await this.storeRepository
              .createQueryBuilder('store')
              .leftJoin('store.ratings', 'rating')
              .select('AVG(rating.rating) as averageRating')
              .where('store.ownerId = :ownerId', { ownerId: user.id })
              .getRawOne();
            
            return {
              ...user,
              rating: storeRating?.averageRating ? parseFloat(storeRating.averageRating).toFixed(1) : '0.0'
            };
          }
          return user;
        })
      );

      res.json({
        users: usersWithRatings,
        pagination: {
          page: Number(page),
          limit: Number(limit),
          total,
          pages: Math.ceil(total / Number(limit))
        }
      });
    } catch (error) {
      res.status(500).json({ error: 'Internal server error' });
    }
  };

  getUserById = async (req: AuthRequest, res: Response) => {
    try {
      const { id } = req.params;
      
      const user = await this.userRepository.findOne({
        where: { id },
        select: ['id', 'name', 'email', 'address', 'role', 'createdAt', 'updatedAt']
      });

      if (!user) {
        return res.status(404).json({ error: 'User not found' });
      }

      let userDetails: any = { ...user };

      // If user is store owner, get their store rating
      if (user.role === UserRole.STORE_OWNER) {
        const storeRating = await this.storeRepository
          .createQueryBuilder('store')
          .leftJoin('store.ratings', 'rating')
          .select('AVG(rating.rating) as averageRating')
          .where('store.ownerId = :ownerId', { ownerId: user.id })
          .getRawOne();
        
        userDetails.rating = storeRating?.averageRating ? parseFloat(storeRating.averageRating).toFixed(1) : '0.0';
      }

      res.json(userDetails);
    } catch (error) {
      res.status(500).json({ error: 'Internal server error' });
    }
  };
}