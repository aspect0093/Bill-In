import path from "node:path";

export const APP_VERSION = "1.0.1";

export const JWT_SECRET: string = process.env.JWT_SECRET ?? "";
if (!JWT_SECRET) throw new Error("JWT_SECRET is required. Add it to your .env file.");
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const PHONE_RE = /^\+\d{1,4}\s?\d{6,14}$/;
export const PASSWORD_RE = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/;
export const COLOR_RE = /^#[0-9a-fA-F]{6}$/;
export const LIMITS = {
  userName: 100,
  userEmail: 254,
  userPhone: 20,
  password: 72,
  roleName: 50,
  categoryName: 60,
  productName: 120,
  productDescription: 1000,
};
export const PRODUCT_IMAGE_MAX_BYTES = 50 * 1024 * 1024;
export const PRODUCT_IMAGE_SIZE = 800;
export const UPLOAD_ROOT = path.resolve(process.cwd(), "uploads");
export const PRODUCT_UPLOAD_DIR = path.join(UPLOAD_ROOT, "products");
export const PRODUCT_IMAGE_URL_PREFIX = "/uploads/products/";
export const BRAND_UPLOAD_DIR = path.join(UPLOAD_ROOT, "brand");
export const BRAND_URL_PREFIX = "/uploads/brand/";
export const DEFAULT_APP_ICON_URL = "/brand/bill-in-icon-512.png";
export const DEFAULT_FAVICON_URL = "/favicon-32x32.png";
export const BRAND_IMAGE_MAX_BYTES = 50 * 1024 * 1024;

export const PERMISSION_OPTIONS = [
  { key: "manage_users", label: "Manage Users", shortLabel: "Users" },
  { key: "manage_roles", label: "Manage Roles", shortLabel: "Roles" },
  { key: "manage_products", label: "Manage Products", shortLabel: "Products" },
  { key: "manage_categories", label: "Manage Categories", shortLabel: "Categories" },
  { key: "manage_customers", label: "Manage Customers", shortLabel: "Customers" },
  { key: "manage_bills", label: "Manage Bills", shortLabel: "Bills" },
  { key: "manage_sales", label: "Manage Sales", shortLabel: "Sales" },
  { key: "manage_design", label: "Manage Design", shortLabel: "Design" },
  { key: "manage_integrations", label: "Manage Integrations", shortLabel: "Integrations" },
  { key: "manage_dashboard", label: "Manage Dashboard", shortLabel: "Dashboard" },
  { key: "manage_settings", label: "Manage Settings", shortLabel: "Settings" },
];
export const PERMISSION_KEYS = PERMISSION_OPTIONS.map(p => p.key);
export const DEFAULT_ROLE_NAMES = ["owner", "employee", "staff", "customer"];

export const MSG = {
  missingSignInFields: "Please enter your email and password.",
  missingSignUpFields: "Please fill in all required fields.",
  invalidEmail: "Please enter a valid email address.",
  invalidPhone: "Please enter a valid Indian phone number (+91XXXXXXXXXX).",
  weakPassword: "Password must be 8+ characters with uppercase, lowercase, number, and symbol.",
  invalidCredentials: "Invalid email or password. Please try again.",
  signupFailed: "Unable to create your account. Please check your details or sign in if you already have an account.",
  duplicateUser: "This email or phone number is already registered.",
  invalidRole: "Please select a valid role.",
  missingRoleFields: "Please enter a role name and valid colors.",
  invalidColor: "Please enter a valid hex color (for example #ff4500).",
  invalidPermissions: "Please select valid permissions.",
  duplicateRole: "A role with this name already exists.",
  roleNotFound: "Role not found.",
  defaultRoleCannotDelete: "Default roles cannot be deleted.",
  roleInUse: "This role is assigned to users and cannot be deleted.",
  serverError: "Something went wrong. Please try again.",
  signInRequired: "Please sign in to continue.",
  sessionExpired: "Your session has expired. Please sign in again.",
  forbidden: "You are not authorized to perform this action.",
  userNotFound: "User not found.",
  missingCategoryFields: "Please enter a category name.",
  categoryNameTooLong: "Category name must be 60 characters or fewer.",
  duplicateCategory: "A category with this name already exists.",
  categoryNotFound: "Category not found.",
  userNameTooLong: "Name must be 100 characters or fewer.",
  userEmailTooLong: "Email must be 254 characters or fewer.",
  passwordTooLong: "Password must be 72 characters or fewer.",
  roleNameTooLong: "Role name must be 50 characters or fewer.",
  invalidTheme: "Please choose valid hex colors for all theme fields.",
  invalidCurrency: "Currency must be a 3-letter ISO code (for example USD, INR, EUR).",
  invalidCurrencySymbol: "Please provide a currency symbol.",
  appNameRequired: "Please enter an app name.",
  appNameTooLong: "App name must be 100 characters or less.",
  invalidCountryCode: "Country code must be like +91, +1, +44.",
  missingSettingsFields: "No settings provided to update.",
  themeNameTooLong: "Theme name must be 50 characters or fewer.",
  missingProductFields: "Please enter a product name and price.",
  missingBillFields: "Please add at least one item or a total.",
  insufficientStock: "Not enough stock for the selected product.",
  productNameTooLong: "Product name must be 120 characters or fewer.",
  productDescriptionTooLong: "Product description must be 1000 characters or fewer.",
  invalidPrice: "Please enter a valid price (up to 2 decimal places).",
  invalidStock: "Stock must be a non-negative whole number.",
  productCategoryRequired: "Please select a category.",
  productCategoryNotFound: "The selected category does not exist.",
  productNotFound: "Product not found.",
  invalidImage: "Please upload a valid image file.",
  imageTooLarge: "Image must be 50 MB or smaller.",
  brandImageTooLarge: "Image must be 50 MB or smaller.",
  invalidPrinterWidth: "Printer width must be a whole number between 10 and 500 mm.",
};

export const DEFAULT_THEME = {
  themeName: "Racing Black",
  appName: "Bill-In",
  primaryColor: "#ff4500",
  primaryForegroundColor: "#ffffff",
  backgroundColor: "#1a1a1a",
  foregroundColor: "#f5f5f5",
  cardColor: "#242424",
  mutedColor: "#2a2a2a",
  mutedForegroundColor: "#a3a3a3",
  borderColor: "#333333",
  invoiceHeaderColor: "#ff4500",
  invoiceAccentColor: "#ff4500",
  invoiceTextColor: "#111827",
};
export const THEME_COLOR_FIELDS = [
  "primaryColor",
  "primaryForegroundColor",
  "backgroundColor",
  "foregroundColor",
  "cardColor",
  "mutedColor",
  "mutedForegroundColor",
  "borderColor",
] as const;
export const INVOICE_COLOR_FIELDS = [
  "invoiceHeaderColor",
  "invoiceAccentColor",
  "invoiceTextColor",
] as const;
