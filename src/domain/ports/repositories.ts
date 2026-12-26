/**
 * Repository port interfaces (driven ports in hexagonal architecture)
 * @module domain/ports/repositories
 */

import type { Product } from "../entities/product";
import type {
  Order,
  CreateOrderPayload,
  OrderFilters,
  WilayaOrderStats,
  ProductSalesStat,
} from "../entities/order";

import type { DeliveryZone } from "../entities/delivery";
import type { SupplierOrder, SupplierOrderInput } from "../entities/supplier-order";

/**
 * Product repository interface
 */
export interface IProductRepository {
  /**
   * Get all products (including inactive)
   */
  getAll(): Promise<Product[]>;

  /**
   * Get all active products
   */
  getAllActive(): Promise<Product[]>;

  /**
   * Get all active products with pagination
   */
  getAllActivePaginated(limit: number, offset: number): Promise<Product[]>;

  /**
   * Get count of active products
   */
  getActiveCount(): Promise<number>;

  /**
   * Get product by slug
   */
  getBySlug(slug: string): Promise<Product | null>;

  /**
   * Get product by ID
   */
  getById(id: string): Promise<Product | null>;

  /**
   * Create new product
   */
  create(
    product: Omit<Product, "id" | "createdAt" | "updatedAt">,
  ): Promise<Product>;

  /**
   * Update product
   */
  update(id: string, product: Partial<Product>): Promise<Product>;

  /**
   * Toggle product active status
   */
  toggleActive(id: string): Promise<void>;

  /**
   * Delete product
   */
  delete(id: string): Promise<void>;
}

/**
 * Order repository interface
 */
export interface IOrderRepository {
  /**
   * Create new order
   */
  create(payload: CreateOrderPayload): Promise<Order>;

  /**
   * Get order by ID
   */
  getById(id: string): Promise<Order | null>;

  /**
   * Get all orders (for admin)
   */
  getAll(limit?: number): Promise<Order[]>;

  /**
   * Get orders with filters
   */
  getAllWithFilters(filters?: OrderFilters, limit?: number): Promise<Order[]>;

  /**
   * Get top wilayas by order count
   */
  getTopWilayas(limit?: number): Promise<WilayaOrderStats[]>;

  /**
   * Get units sold per product (delivered orders only), most-sold first
   */
  getTopProducts(limit?: number): Promise<ProductSalesStat[]>;

  /**
   * Update order status
   */
  updateStatus(id: string, status: Order["status"]): Promise<void>;

  /**
   * Get recent orders
   */
  getRecent(count: number): Promise<Order[]>;

  /**
   * Delete order
   */
  delete(id: string): Promise<void>;
}

export interface IDeliveryRepository {
  /**
   * Get all distinct wilayas (provinces)
   */
  getWilayas(): Promise<DeliveryZone[]>;

  /**
   * Get all communes for a specific wilaya
   */
  getCommunesByWilaya(wilayaCode: string): Promise<DeliveryZone[]>;

  /**
   * Get a specific delivery zone by ID
   */
  getZone(id: string): Promise<DeliveryZone | null>;
}

/**
 * Storage service interface for image uploads
 */
export interface IStorageService {
  /**
   * Upload image file
   */
  upload(file: File, path: string): Promise<string>;

  /**
   * Delete image by URL
   */
  delete(url: string): Promise<void>;

  /**
   * Get public URL for path
   */
  getPublicUrl(path: string): string;
}

/**
 * Supplier (restock) order repository interface.
 * Methods returning null mean the order doesn't exist.
 */
export interface ISupplierOrderRepository {
  /** Newest first */
  getAll(): Promise<SupplierOrder[]>;
  getById(id: string): Promise<SupplierOrder | null>;
  create(input: SupplierOrderInput): Promise<SupplierOrder>;
  update(id: string, input: SupplierOrderInput): Promise<SupplierOrder | null>;
  markSent(id: string): Promise<SupplierOrder | null>;
  delete(id: string): Promise<void>;
}
