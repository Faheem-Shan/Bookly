from django.urls import path
from rest_framework_simplejwt.views import TokenRefreshView
from .views import (
    CheckUsernameView,
    RegisterView,
    LoginView,
    ForgotPasswordView,
    VerifyEmailView,
    ResetPasswordView,
    UserProfileView,
    ChangePasswordView,
    LogoutView,
)

urlpatterns = [
    path('register/', RegisterView.as_view(), name='register'),
    path('login/', LoginView.as_view(), name='login'),
    path('check-username/', CheckUsernameView.as_view(), name='check-username'),
    path('token/refresh/', TokenRefreshView.as_view(), name='token_refresh'),
    path('logout/', LogoutView.as_view(), name='logout'),
    path('forgot-password/', ForgotPasswordView.as_view(), name='forgot-password'),
    path('verify-email/', VerifyEmailView.as_view(), name='verify-email'),
    path('reset-password/', ResetPasswordView.as_view(), name='reset-password'),
    path('profile/', UserProfileView.as_view(), name='user-profile'),
    path('change-password/', ChangePasswordView.as_view(), name='change-password'),
]
