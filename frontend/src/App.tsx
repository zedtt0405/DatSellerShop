import { Route, Routes } from 'react-router'
import MustChangePasswordGate from './components/auth/MustChangePasswordGate.tsx'
import AdminLayout from './layouts/AdminLayout.tsx'
import MainLayout from './layouts/MainLayout.tsx'
import AddressesPage from './pages/AddressesPage.tsx'
import CartPage from './pages/CartPage.tsx'
import ChangePasswordPage from './pages/ChangePasswordPage.tsx'
import CheckoutPage from './pages/CheckoutPage.tsx'
import ForgotPasswordPage from './pages/ForgotPasswordPage.tsx'
import HomePage from './pages/HomePage.tsx'
import LoginPage from './pages/LoginPage.tsx'
import ResetPasswordPage from './pages/ResetPasswordPage.tsx'
import NotFoundPage from './pages/NotFoundPage.tsx'
import OrderDetailPage from './pages/OrderDetailPage.tsx'
import OrdersPage from './pages/OrdersPage.tsx'
import ProductDetailPage from './pages/ProductDetailPage.tsx'
import ProfilePage from './pages/ProfilePage.tsx'
import RegisterPage from './pages/RegisterPage.tsx'
import ShopPage from './pages/ShopPage.tsx'
import TrendDetailPage from './pages/TrendDetailPage.tsx'
import TrendsPage from './pages/TrendsPage.tsx'
import VirtualTryOnPage from './pages/VirtualTryOnPage.tsx'
import WishlistPage from './pages/WishlistPage.tsx'
import AdminAccountDetailPage from './pages/admin/AdminAccountDetailPage.tsx'
import AdminAccountsPage from './pages/admin/AdminAccountsPage.tsx'
import AdminCatalogPage from './pages/admin/AdminCatalogPage.tsx'
import AdminCustomersPage from './pages/admin/AdminCustomersPage.tsx'
import AdminDashboardPage from './pages/admin/AdminDashboardPage.tsx'
import AdminOrdersPage from './pages/admin/AdminOrdersPage.tsx'
import AdminPaymentsPage from './pages/admin/AdminPaymentsPage.tsx'
import AdminProductsPage from './pages/admin/AdminProductsPage.tsx'
import AdminReviewsPage from './pages/admin/AdminReviewsPage.tsx'
import AdminShowcasePage from './pages/admin/AdminShowcasePage.tsx'
import AdminSupportPage from './pages/admin/AdminSupportPage.tsx'
import AdminTrendAlertsPage from './pages/admin/AdminTrendAlertsPage.tsx'
import AdminTrendsPage from './pages/admin/AdminTrendsPage.tsx'
import AdminVouchersPage from './pages/admin/AdminVouchersPage.tsx'
import VnPayReturnPage from './pages/VnPayReturnPage.tsx'

function App() {
  return (
    <Routes>
      {/* Standalone: avoids MainLayout chrome and cart/wishlist/support side-requests. */}
      <Route path="/change-password" element={<ChangePasswordPage />} />

      <Route
        path="/admin"
        element={
          <MustChangePasswordGate>
            <AdminLayout />
          </MustChangePasswordGate>
        }
      >
        <Route index element={<AdminDashboardPage />} />
        <Route path="products" element={<AdminProductsPage />} />
        <Route path="catalog" element={<AdminCatalogPage />} />
        <Route path="orders" element={<AdminOrdersPage />} />
        <Route path="payments" element={<AdminPaymentsPage />} />
        <Route path="customers" element={<AdminCustomersPage />} />
        <Route path="reviews" element={<AdminReviewsPage />} />
        <Route path="support" element={<AdminSupportPage />} />
        <Route path="vouchers" element={<AdminVouchersPage />} />
        <Route path="showcase" element={<AdminShowcasePage />} />
        <Route path="trends" element={<AdminTrendsPage />} />
        <Route path="trend-alerts" element={<AdminTrendAlertsPage />} />
        <Route path="accounts" element={<AdminAccountsPage />} />
        <Route path="accounts/:id" element={<AdminAccountDetailPage />} />
      </Route>

      <Route
        element={
          <MustChangePasswordGate>
            <MainLayout />
          </MustChangePasswordGate>
        }
      >
        <Route path="/" element={<HomePage />} />
        <Route path="/shop" element={<ShopPage />} />
        <Route path="/shop/:slug" element={<ProductDetailPage />} />
        <Route path="/try-on" element={<VirtualTryOnPage />} />
        <Route path="/trends" element={<TrendsPage />} />
        <Route path="/trends/:slug" element={<TrendDetailPage />} />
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
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}

export default App
