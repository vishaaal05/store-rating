import { Request, Response } from 'express';
import { AppDataSource } from '../config/database';
import { Store } from '../entities/Store';
import { Rating } from '../entities/Rating';
import { User } from '../entities/User';
import { AuthRequest } from '../middleware/auth';

export class StoreController {
  private storeRepository = AppDataSource.getRepository(Store);
  private ratingRepository = AppDataSource.getRepository(Rating);
  private userRepository = AppDataSource.getRepository(User);

  getStores = async (req: AuthRequest, res: Response) => {
    try {
      const { page = 1, limit = 10, search, sortBy = 'name', sortOrder = 'ASC' } = req.query;
      const userId = req.user!.id;

      let queryBuilder = this.storeRepository
        .createQueryBuilder('store')
        .leftJoin('store.ratings', 'rating')
        .leftJoin('store.ratings', 'userRating', 'userRating.userId = :userId', { userId })
        .select([
          'store.id',
          'store.name',
          'store.address',
          'AVG(rating.rating) as averageRating',
          'userRating.rating as userRating'
        ])
        .groupBy('store.id, userRating.rating');

      // Apply search filters
      if (search) {
        queryBuilder.where('store.name ILIKE :search OR store.address ILIKE :search', { search: `%${search}%` });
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
          id: store.store_id,
          name: store.store_name,
          address: store.store_address,
          overallRating: store.averageRating ? parseFloat(store.averageRating).toFixed(1) : '0.0',
          userRating: store.userRating || null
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

  submitRating = async (req: AuthRequest, res: Response) => {
    try {
      const { rating, storeId } = req.body;
      const userId = req.user!.id;

      // Check if store exists
      const store = await this.storeRepository.findOne({ where: { id: storeId } });
      if (!store) {
        return res.status(404).json({ error: 'Store not found' });
      }

      // Check if user already rated this store
      const existingRating = await this.ratingRepository.findOne({
        where: { userId, storeId }
      });

      if (existingRating) {
        // Update existing rating
        existingRating.rating = rating;
        await this.ratingRepository.save(existingRating);
        res.json({ message: 'Rating updated successfully' });
      } else {
        // Create new rating
        const newRating = this.ratingRepository.create({
          rating,
          userId,
          storeId
        });
        await this.ratingRepository.save(newRating);
        res.status(201).json({ message: 'Rating submitted successfully' });
      }
    } catch (error) {
      res.status(500).json({ error: 'Internal server error' });
    }
  };

  getStoreOwnerDashboard = async (req: AuthRequest, res: Response) => {
    try {
      const userId = req.user!.id;

      // Get store owned by user
      const store = await this.storeRepository.findOne({ where: { ownerId: userId } });
      if (!store) {
        return res.status(404).json({ error: 'No store found for this owner' });
      }

      // Get average rating
      const averageRating = await this.ratingRepository
        .createQueryBuilder('rating')
        .select('AVG(rating.rating) as average')
        .where('rating.storeId = :storeId', { storeId: store.id })
        .getRawOne();

      // Get users who rated the store
      const ratingsWithUsers = await this.ratingRepository
        .createQueryBuilder('rating')
        .leftJoinAndSelect('rating.user', 'user')
        .where('rating.storeId = :storeId', { storeId: store.id })
        .select(['rating.rating', 'rating.createdAt', 'user.name', 'user.email'])
        .getMany();

      res.json({
        store: {
          id: store.id,
          name: store.name,
          averageRating: averageRating?.average ? parseFloat(averageRating.average).toFixed(1) : '0.0'
        },
        ratings: ratingsWithUsers.map(rating => ({
          rating: rating.rating,
          userName: rating.user.name,
          userEmail: rating.user.email,
          submittedAt: rating.createdAt
        }))
      });
    } catch (error) {
      res.status(500).json({ error: 'Internal server error' });
    }
  };
}