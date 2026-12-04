import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ProductService } from '../../services/product.service';
import {Product, ProductCategory, Size, StockTransferRequest} from '../../models/product.model';

@Component({
  selector: 'app-inventory',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './inventory.component.html',
  styleUrl: './inventory.component.scss'
})
export class InventoryComponent implements OnInit {
  private readonly productService = inject(ProductService);
  readonly categories = Object.values(ProductCategory);
  readonly sizes = Object.values(Size);

  errorMessage: string = '';

  products: Product[] = [];
  selectedCategory: string = 'ALL';
  onlyLowStock: boolean = false;
  searchQuery: string = '';

  // Gestion de la modale de transfert rapide
  selectedProductForTransfer: Product | null = null;
  transferQuantity: number = 1;
  transferToGig: boolean = true;
  transferErrorMessage: string | null = null;

  // État de la modale Création / Édition de produit
  isProductModalOpen: boolean = false;
  isEditMode: boolean = false;
  isSavingProduct: boolean = false;
  productModalError: string = '';

  // Modèle du formulaire
  productForm: Product = this.initEmptyProduct();

  ngOnInit(): void {
    this.loadProducts();
  }

  loadProducts(): void {
    const categoryFilter = this.selectedCategory !== 'ALL'
      ? (this.selectedCategory as ProductCategory)
      : undefined;

    this.productService.getAllProducts(categoryFilter).subscribe({
      next: (data) => {
        this.products = data;
      },
      error: (err) => {
        console.error('Erreur de chargement des produits :', err);
      }
    });
  }

  // Filtrage combiné en mémoire pour la recherche et l'alerte
  get filteredProducts(): Product[] {
    return this.products.filter(p => {
      const matchesSearch = p.name.toLowerCase().includes(this.searchQuery.toLowerCase());
      const matchesAlert = this.onlyLowStock ? this.isLowStock(p) : true;
      return matchesSearch && matchesAlert;
    });
  }

  // Calculs pour les indicateurs (KPIs)
  get totalValue(): number {
    return this.products.reduce((acc, p) => acc + (p.price * (p.homeStock + p.gigStock)), 0);
  }

  get lowStockCount(): number {
    return this.products.filter(p => this.isLowStock(p)).length;
  }

  isLowStock(p: Product): boolean {
    return (p.homeStock + p.gigStock) <= p.alertThreshold;
  }

  // Actions de transfert
  openTransferModal(product: Product): void {
    this.selectedProductForTransfer = product;
    this.transferQuantity = 1;
    this.transferToGig = true;
    this.transferErrorMessage = null;
  }

  closeTransferModal(): void {
    this.selectedProductForTransfer = null;
    this.transferErrorMessage = null;
  }

  confirmTransfer(): void {
    if (!this.selectedProductForTransfer?.id) return;

    const request: StockTransferRequest = {
      quantity: this.transferQuantity,
      toGigLocation: this.transferToGig
    };

    this.productService.transferStock(this.selectedProductForTransfer.id, request).subscribe({
      next: () => {
        this.closeTransferModal();
        this.loadProducts();
      },
      error: (err) => {
        this.transferErrorMessage = err.error?.message || 'Erreur lors du transfert de stock.';
      }
    });
  }

  initEmptyProduct(): Product {
    return {
      name: '',
      category: ProductCategory.TEE_SHIRT,
      size: null,
      price: 0,
      homeStock: 0,
      gigStock: 0,
      alertThreshold: 5
    };
  }

// Ouverture en mode Création (+ Nouveau Produit)
  openCreateModal(): void {
    this.isEditMode = false;
    this.productForm = this.initEmptyProduct();
    this.productModalError = '';
    this.isProductModalOpen = true;
  }

// Ouverture en mode Édition (✎ Éditer sur une ligne)
  openEditModal(product: Product): void {
    this.isEditMode = true;
    // Clonage de l'objet pour ne pas modifier le tableau en direct avant validation
    this.productForm = { ...product };
    this.productModalError = '';
    this.isProductModalOpen = true;
  }

  closeProductModal(): void {
    this.isProductModalOpen = false;
    this.productModalError = '';
  }

  saveProduct(): void {
    if (!this.productForm.name || this.productForm.name.trim() === '') {
      this.productModalError = 'Le nom du produit est obligatoire.';
      return;
    }

    if (this.productForm.price < 0 || this.productForm.homeStock < 0 || this.productForm.gigStock < 0) {
      this.productModalError = 'Les prix et les stocks ne peuvent pas être négatifs.';
      return;
    }

    this.isSavingProduct = true;
    this.productModalError = '';

    const request$ = this.isEditMode && this.productForm.id
      ? this.productService.updateProduct(this.productForm.id, this.productForm)
      : this.productService.createProduct(this.productForm);

    request$.subscribe({
      next: () => {
        this.isSavingProduct = false;
        this.closeProductModal();
        this.loadProducts(); // Rafraîchit le tableau et les KPIs de l'inventaire
      },
      error: (err) => {
        this.isSavingProduct = false;
        this.productModalError = err.error?.message || 'Erreur lors de l’enregistrement du produit.';
      }
    });
  }

  deleteProduct(product: Product): void {
    if (!product.id) return;

    const confirmed = window.confirm(
      `Supprimer définitivement "${product.name}"${product.size ? ' (' + product.size + ')' : ''} ?`
    );

    if (!confirmed) return;

    this.errorMessage = '';

    this.productService.deleteProduct(product.id).subscribe({
      next: () => {
        this.loadProducts(); // Rafraîchit le tableau et les KPIs
      },
      error: (err) => {
        this.errorMessage =
          err.error?.message ||
          'Impossible de supprimer ce produit (il est probablement lié à une vente existante).';
      }
    });
  }
}
