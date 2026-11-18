# Create Admin Feature

## Overview
The Create Admin feature allows Super Admins to create new admin accounts and assign them to colleges. This feature provides a user interface for registering new admin accounts without needing direct database access.

## Features

### 1. Admin Account Creation Form
- **Personal Information**: First name, last name, email, and school ID
- **Security**: Password creation with confirmation
- **Role Selection**: Choose between College Admin or Super Admin
- **College Assignment**: Assign admins to specific colleges (for College Admin role)
- **Validation**: Form validation for all required fields

### 2. Admin Types
- **College Admin**: Manages rooms, reservations, verifications, and faculty approvals for their assigned college
- **Super Admin**: Has full system access and can manage all colleges and admins

### 3. User Interface
- Clean, responsive design
- Real-time form validation
- Success and error messages
- Information panel showing admin permissions and role details

## Access

### Navigation
- **Location**: `/admin/create-admin`
- **Access**: Available in the Super Admin sidebar under "Create Admin"
- **Requirement**: Super Admin role

### Prerequisites
- Must be logged in as a Super Admin
- Backend must be running on `localhost:5000`
- Frontend must be running on `localhost:5173`

## Usage

### Step-by-Step Guide

1. **Login as Super Admin**
   - Use your super admin credentials (`superadmin@roomreserve.edu` / `Password123!`)
   - Navigate to the super admin dashboard

2. **Access Create Admin Page**
   - Click on "Create Admin" in the sidebar
   - Or navigate directly to `/admin/create-admin`

3. **Fill in Admin Details**
   - **First Name**: Admin's first name
   - **Last Name**: Admin's last name
   - **Email**: Admin's email address
   - **School ID**: Admin's school ID (e.g., ADM-00001)
   - **Assign to College**: Select which college the admin will manage
   - **Admin Type**: Choose between College Admin or Super Admin
   - **Password**: Admin's password (minimum 6 characters)
   - **Confirm Password**: Verify the password

4. **Submit Form**
   - Click "Create Admin Account"
   - Wait for confirmation message
   - New admin account will be created

### Example Admin Creation

```json
{
  "firstName": "John",
  "lastName": "Doe",
  "email": "john.doe@college.edu",
  "schoolId": "ADM-00002",
  "password": "SecurePassword123!",
  "confirmPassword": "SecurePassword123!"
}
```

## Technical Implementation

### Frontend Files
- **CreateAdmin.jsx**: Main component for the create admin page
- **CreateAdmin.css**: Styling for the create admin page
- **App.jsx**: Route configuration
- **sidebar.jsx**: Navigation menu integration

### Backend Integration
- **Endpoint**: `POST /api/auth/register`
- **Method**: Standard registration endpoint with role "ADMIN"
- **Validation**: Email format, password strength, required fields
- **College Assignment**: Handled by backend based on creating admin's college

### Database Schema
- **Table**: `users`
- **Role**: "ADMIN"
- **College**: Automatically assigned from creating admin's college
- **Status**: "ACTIVE" by default

## Security Considerations

1. **Password Requirements**
   - Minimum 6 characters
   - Case-sensitive
   - No special characters required

2. **Email Validation**
   - Must be a valid email format
   - Will be checked for uniqueness

3. **School ID Validation**
   - Must be unique
   - Format: Typically follows institutional standards

4. **Role Assignment**
   - Hardcoded to "ADMIN" role
   - College assignment is automatic

## Testing

### Test Script
Run the test script to verify functionality:
```bash
./test-create-admin.sh
```

### Manual Testing Steps
1. Login as College Admin
2. Navigate to Create Admin page
3. Fill out form with valid data
4. Submit form
5. Verify success message
6. Check new admin account in database

### Expected Outcomes
- ✅ Form validates all inputs
- ✅ Success message appears on successful creation
- ✅ New admin account is created in database
- ✅ New admin can login with created credentials
- ✅ New admin has correct permissions for assigned college

## Troubleshooting

### Common Issues

1. **Form Submission Fails**
   - Check backend is running
   - Verify email format is correct
   - Ensure password meets requirements

2. **Email Already Exists**
   - Use a different email address
   - Check if admin already exists

3. **Permission Errors**
   - Verify user has College Admin role
   - Check college assignment in database

4. **UI Issues**
   - Check browser console for errors
   - Verify CSS files are loaded properly

## Future Enhancements

1. **Password Strength Indicator**
   - Visual feedback for password strength
   - Requirements checklist

2. **Bulk Admin Creation**
   - CSV upload for multiple admin creation
   - Batch processing

3. **Admin Profile Management**
   - Edit existing admin profiles
   - Reset admin passwords

4. **Activity Logging**
   - Log admin creation events
   - Track admin account changes

## Support

For issues or questions regarding the Create Admin feature:
1. Check the troubleshooting section
2. Review the test script output
3. Verify backend and frontend logs
4. Contact development team for assistance