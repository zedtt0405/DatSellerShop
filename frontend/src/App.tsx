import { Route, Routes } from 'react-router'
import AdminLayout from './layouts/AdminLayout.tsx'
import MainLayout from './layouts/MainLayout.tsx'
import AddressesPage from './pages/AddressesPage.tsx'
import CartPage from './pages/CartPage.tsx'
import CheckoutPage from './pages/CheckoutPage.tsx'
import ForgotPasswordPage from './pages/ForgotPasswordPage.tsx'
import HomePage from './pages/HomePage.tsx'
import LoginPage from './pages/LoginPage.tsx'
import NotFoundPage from './pages/NotFoundPage.tsx'
import OrderDetailPage from './pages/OrderDetailPage.tsx'
import OrdersPage from './pages/OrdersPage.tsx'
import ProductDetailPage from './pages/ProductDetailPage.tsx'
import ProfilePage from './pages/ProfilePage.tsx'
import RegisterPage from './pages/RegisterPage.tsx'
import ShopPage from './pages/ShopPage.tsx'
import VirtualTryOnPage from './pages/VirtualTryOnPage.tsx'
import WishlistPage from './pages/WishlistPage.tsx'
import AdminCatalogPage from './pages/admin/AdminCatalogPage.tsx'
import AdminCustomersPage from './pages/admin/AdminCustomersPage.tsx'
import AdminDashboardPage from './pages/admin/AdminDashboardPage.tsx'
import AdminOrdersPage from './pages/admin/AdminOrdersPage.tsx'
import AdminPaymentsPage from './pages/admin/AdminPaymentsPage.tsx'
import AdminProductsPage from './pages/admin/AdminProductsPage.tsx'
import AdminReviewsPage from './pages/admin/AdminReviewsPage.tsx'
import AdminVouchersPage from './pages/admin/AdminVouchersPage.tsx'
import VnPayReturnPage from './pages/VnPayReturnPage.tsx'

function App() {
  return (
    <Routes>
      <Route path="/admin" element={<AdminLayout />}>
        <Route index element={<AdminDashboardPage />} />
        <Route path="products" element={<AdminProductsPage />} />
        <Route path="catalog" element={<AdminCatalogPage />} />
        <Route path="orders" element={<AdminOrdersPage />} />
        <Route path="payments" element={<AdminPaymentsPage />} />
        <Route path="customers" element={<AdminCustomersPage />} />
        <Route path="reviews" element={<AdminReviewsPage />} />
        <Route path="vouchers" element={<AdminVouchersPage />} />
      </Route>

      <Route element={<MainLayout />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/shop" element={<ShopPage />} />
        <Route path="/shop/:slug" element={<ProductDetailPage />} />
        <Route path="/try-on" element={<VirtualTryOnPage />} />
        <Route path="/cart" element={<CartPage />} />
        <Route path="/checkout" element={<CheckoutPage />} />
        <Route path="/payment/vnpay-return" element={<VnPayReturnPage />} />
        <Route path="/orders" element={<OrdersPage />} />
        <Route path="/orders/:orderNumber" element={<OrderDetailPage />} />
        <Route path="/wishlist" element={<WishlistPage />} />
        <Route path="/profile" element={<ProfilePage />} />
        <Route path="/addresses" element={<AddressesPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}

export default App
