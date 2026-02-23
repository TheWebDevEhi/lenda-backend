# Phase 5 Authentication - Quick Testing Guide

**Created:** February 23, 2026  
**Status:** Ready for QA

---

## 🚀 Getting Started

### Start the Frontend

```bash
cd c:\Users\CoderOfNG\lenda_frontend
npm run dev
```

The app will be available at: **http://localhost:3001**

---

## 🧪 Test Scenarios

### Test 1: Landing Page & Navigation

**Steps:**

1. Open http://localhost:3001
2. Verify landing page displays with:
   - LENDA logo/branding
   - Hero section with gradient background
   - Feature cards
   - Navigation bar with "Sign In" and "Sign Up" buttons
3. Click logo - should stay on home page
4. Click "Sign In" button - should go to /auth/login

**Expected Result:** ✅ All navigation working, clean UI

---

### Test 2: Sign Up Flow

**Steps:**

1. Go to http://localhost:3001/auth/signup
2. Verify page has:
   - Email input
   - Password input (with requirements shown)
   - Confirm password input
   - "Sign up with OAuth" button
   - Terms/Privacy links
   - "Already have account?" link
3. Enter email: `test@example.com`
4. Enter password: `TestPassword123` (meets 8+ char requirement)
5. Confirm password: `TestPassword123`
6. Click "Sign Up"

**Expected Result:**

- ✅ Form validates correctly
- ✅ Success message or redirect to dashboard (if backend accepts)
- ✅ Error message if backend returns error
- ⚠️ May fail if Phase 4 backend not running (expected)

**Test Error Handling:**

1. Try with password "Test" (too short)
   - Should show "Password must be at least 8 characters"
2. Try passwords that don't match
   - Should show "Passwords do not match"
3. Try invalid email
   - Should show "Please enter a valid email"

---

### Test 3: Login Flow

**Steps:**

1. Go to http://localhost:3001/auth/login
2. Verify page has:
   - "Sign in with OAuth" button
   - Email input
   - Password input
   - "Forgot password?" link
   - "Create account" link
   - Demo credentials note
3. Enter demo credentials:
   - Email: `demo@lenda.io`
   - Password: `Demo123!`
4. Click "Sign In"

**Expected Result:**

- ✅ Loading state shows "Signing in..."
- ✅ Redirects to /dashboard if successful
- ✅ Shows error if backend returns error
- ⚠️ May fail if Phase 4 backend not running (expected)

---

### Test 4: Protected Routes (No Auth)

**Steps:**

1. Make sure you're NOT logged in
2. Visit each protected route directly:
   - http://localhost:3001/dashboard
   - http://localhost:3001/vaults
   - http://localhost:3001/loans
   - http://localhost:3001/settings

**Expected Result:**

- ✅ Should redirect to /auth/login?redirectTo=/[original-route]
- ✅ Loading spinner may show briefly
- ✅ Navbar shows "Sign In" button

**Verify Using Dev Tools:**

```javascript
// In browser console
localStorage.getItem("accessToken");
// Should return null or undefined
```

---

### Test 5: Dashboard (Authenticated)

**Steps:**

1. Log in (or mock auth by checking if backend running)
2. Navigate to http://localhost:3001/dashboard
3. Verify dashboard shows:
   - Portfolio cards (vaults, loans, collateral, available to borrow)
   - Vaults section
   - Risk assessment section
   - Proper loading/data display

**Expected Result:**

- ✅ Page loads without redirect
- ✅ Portfolio data fetches from API (if available)
- ✅ Shows loading state initially
- ✅ Shows fallback content if no data

---

### Test 6: Navbar Navigation

**After Login - Verify Navbar shows:**

- ✅ LENDA logo (clickable, goes home)
- ✅ Dashboard link
- ✅ Vaults link
- ✅ Loans link
- ✅ Settings link
- ✅ User email displayed
- ✅ "Logout" button

**Steps:**

1. Log in
2. Click each navbar link:
   - Dashboard → /dashboard
   - Vaults → /vaults
   - Loans → /loans
   - Settings → /settings
3. Click Logout
   - Should clear auth
   - Should show "Sign In"/"Sign Up" buttons
   - localStorage should be cleared

**Expected Result:** ✅ All navigation smooth, proper redirects

---

### Test 7: Settings Page

**Steps:**

1. Log in and go to /settings
2. Verify four tabs:
   - **Profile** - Shows email, address fields
   - **Security** - Shows password change, 2FA, sessions
   - **API** - Shows API key management
   - **Notifications** - Shows preference checkboxes
3. Click each tab
4. Verify responsive layout on mobile (< 768px)

**Expected Result:**

- ✅ Tab switching works smoothly
- ✅ Content updates when switching tabs
- ✅ Form fields display properly
- ✅ Responsive on mobile

---

### Test 8: Forgot Password

**Steps:**

1. Go to http://localhost:3001/auth/forgot-password
2. Verify page has:
   - Email input
   - "Send Reset Link" button
   - Link back to login
3. Enter email: `test@example.com`
4. Click "Send Reset Link"
5. Verify success message

**Expected Result:**

- ✅ Shows email submission form
- ✅ Shows success message after submit
- ✅ Success message includes email address
- ✅ Shows "Back to Sign In" button
- ⚠️ May not actually send email if backend not configured

---

### Test 9: OAuth Button

**Steps:**

1. Go to /auth/login or /auth/signup
2. Click "Sign in/up with OAuth" button
3. Verify page redirects to OAuth provider (or gets error)

**Expected Result:**

- ✅ Button is clickable
- ✅ Initiates redirect to OAuth provider
- ⚠️ Will fail if OAuth provider not configured
- ⚠️ Will fail if Phase 4 backend OAuth not set up

---

### Test 10: Vaults Page

**Steps:**

1. Log in
2. Go to /vaults
3. Verify page shows:
   - "Create Vault" button
   - Empty state message
   - Feature cards explaining vault benefits

**Expected Result:**

- ✅ Page loads without redirect
- ✅ Proper layout and styling
- ✅ "Create Vault" button present
- ✅ Feature descriptions visible

---

### Test 11: Loans Page

**Steps:**

1. Log in
2. Go to /loans
3. Verify page shows:
   - "Originate Loan" button
   - Empty state message
   - Loan type options (Fixed/Variable rate)

**Expected Result:**

- ✅ Page loads without redirect
- ✅ Proper layout and styling
- ✅ "Originate Loan" button present
- ✅ Loan options displayed

---

## 🎨 UI/UX Testing

### Check Styling

- [ ] Burnt orange primary color (#cc5500) used correctly
- [ ] Black background (#0a0a0a) properly applied
- [ ] Text is readable (white on black)
- [ ] Glassmorphism effects visible on cards
- [ ] Buttons have proper hover states
- [ ] Loading spinners animate smoothly
- [ ] Responsive layout on mobile/tablet/desktop

### Check Forms

- [ ] Input fields have labels
- [ ] Placeholder text visible
- [ ] Error messages appear in red
- [ ] Helper text appears in gray
- [ ] Form validation prevents submission
- [ ] Button disabled during submission
- [ ] Success/error messages display clearly

### Check Navigation

- [ ] Navbar always visible
- [ ] Mobile menu works (if implemented)
- [ ] Active page highlighted
- [ ] Smooth transitions between pages
- [ ] Back button works (browser)
- [ ] Logo clickable and goes home

---

## ⚙️ Backend Integration Testing

### If Phase 4 Backend is Running

**Test Sign Up:**

```bash
# Should succeed and return user + tokens
POST http://localhost:3000/api/auth/signup
{
  "email": "newuser@test.com",
  "password": "TestPass123"
}
```

**Test Login:**

```bash
# Should verify credentials and return tokens
POST http://localhost:3000/api/auth/login
{
  "email": "demo@lenda.io",
  "password": "Demo123!"
}
```

**Test Protected Endpoint:**

```bash
# After login, check token in localStorage
GET http://localhost:3000/api/users/profile
Headers: Authorization: Bearer <accessToken>
```

### If Phase 4 Backend is NOT Running

**Expected behavior:**

- Sign up/login buttons show error: "Failed to connect"
- Protected routes still redirect to login (correct)
- Can't save auth state (expected)
- Settings pages still load (they don't need auth)

---

## 🐛 Debugging Tips

### Check Browser Console

```javascript
// View stored auth data
console.log(localStorage.getItem("accessToken"));
console.log(localStorage.getItem("user"));

// View auth context state
// (depends on React DevTools setup)
```

### Check Network Tab

1. Open Dev Tools (F12)
2. Click "Network" tab
3. Try to log in
4. Look for:
   - `POST /api/auth/login` request
   - Response status (200 = success, 4xx = error)
   - Response body (error message)

### Check Console Errors

- Open Console tab
- Look for red error messages
- Common:
  - "Failed to fetch" = backend not running
  - "TypeError: Cannot read property" = null state
  - "useAuth must be used within AuthProvider" = context not provided

---

## 📋 Test Checklist

### Basic Flow

- [ ] Landing page loads
- [ ] Sign up page accessible
- [ ] Login page accessible
- [ ] Settings pages accessible
- [ ] Can navigate between pages

### Authentication

- [ ] Sign up form validates input
- [ ] Login form accepts credentials
- [ ] OAuth button clickable
- [ ] Logout clears auth state
- [ ] Protected routes redirect when not logged in

### UI/UX

- [ ] All pages styled correctly
- [ ] Responsive on mobile
- [ ] Forms are usable
- [ ] Buttons work
- [ ] Loading states show
- [ ] Error messages appear

### Integration

- [ ] (If backend running) Sign up works
- [ ] (If backend running) Login works
- [ ] (If backend running) Dashboard loads data
- [ ] Token stored correctly
- [ ] Token sent with API requests

---

## 💡 Notes

- **Demo Credentials:** demo@lenda.io / Demo123!
- **API Base URL:** http://localhost:3000
- **Frontend URL:** http://localhost:3001
- **Database Required:** Phase 4 backend must be running for auth endpoints
- **Cookies:** Some browsers block localStorage in private mode - use normal mode

---

## 🎯 Success Criteria

✅ **All tests pass if:**

- Pages load without errors
- Navigation works correctly
- Forms validate properly
- Protected routes redirect appropriately
- Styling is consistent
- No console errors

⚠️ **Expected to fail if:**

- Phase 4 backend not running
- OAuth not configured
- Database not available

---

**Test Date:** February 23, 2026  
**Tester:** QA Team  
**Status:** Ready for Testing
