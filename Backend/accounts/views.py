import logging

from django.conf import settings
from django.utils.http import urlsafe_base64_encode, urlsafe_base64_decode
from django.utils.encoding import force_bytes, force_str
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from rest_framework.throttling import ScopedRateThrottle
from django.contrib.auth import authenticate
from django.contrib.auth.models import User
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework_simplejwt.tokens import RefreshToken, TokenError
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError

from .serializers import RegisterSerializer, UserSerializer
from .tasks import send_password_reset_email, send_verification_email
from .token_utils import (
    email_verification_token_generator,
    password_reset_token_generator,
    revoke_user_refresh_tokens,
)

logger = logging.getLogger(__name__)

# Create your views here.

# ── Registration ────────────────────────────────────────────────────────────
class RegisterView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'auth'

    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        if serializer.is_valid():
            user = serializer.save()
            user.is_active = False
            user.save(update_fields=['is_active'])

            uid = urlsafe_base64_encode(force_bytes(user.pk))
            verification_token = email_verification_token_generator.make_token(user)
            try:
                send_verification_email.delay(user.pk, uid, verification_token)
            except Exception as exc:
                logger.error('Verification email task could not be queued for user %s: %s', user.pk, exc)
                user.delete()
                return Response(
                    {'error': 'Registration email could not be queued. Please try again.'},
                    status=status.HTTP_503_SERVICE_UNAVAILABLE,
                )

            return Response({
                'success': True,
                'message': 'Registration successful. Please verify your email before logging in.',
            }, status=status.HTTP_201_CREATED)

        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)



#     def post(self, request):
#         username = request.data.get('username')
#         password = request.data.get('password')

#         user = authenticate(username=username, password=password)

#         if not user:
#             return Response(
#                 {'success': False, 'message': 'Invalid credentials'},
#                 status=status.HTTP_401_UNAUTHORIZED
#             )

#         if user.profile.is_blocked:
#             return Response(
#                 {'success': False, 'message': 'Your account is blocked'},
#                 status=status.HTTP_403_FORBIDDEN
#             )

#         refresh = RefreshToken.for_user(user)

#         return Response({
#         'success': True,
#         'access': str(refresh.access_token),
#         'refresh': str(refresh), # Add this!
#         'user': UserSerializer(user).data
#     }, status=status.HTTP_200_OK)

# ── Login ────────────────────────────────────────────────────────────────────
class LoginView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'auth'

    def post(self, request):
        username = request.data.get('username', '').strip()
        password = request.data.get('password', '')

        if not username or not password:
            return Response(
                {'success': False, 'message': 'Username and password are required'},
                status=status.HTTP_400_BAD_REQUEST
            )

        user = authenticate(username=username, password=password)

        if not user:
            # ModelBackend returns None for inactive users. If the password is
            # correct, tell them to verify their email instead of "invalid
            # credentials" (only revealed to someone who knows the password).
            pending = User.objects.filter(username=username, is_active=False).first()
            if pending and pending.check_password(password):
                return Response(
                    {'success': False, 'message': 'Please verify your email address before logging in.'},
                    status=status.HTTP_403_FORBIDDEN
                )
            return Response(
                {'success': False, 'message': 'Invalid credentials'},
                status=status.HTTP_401_UNAUTHORIZED
            )

        profile = getattr(user, 'profile', None)
        if profile and profile.is_blocked:
            return Response(
                {'success': False, 'message': 'Your account is blocked. Contact support.'},
                status=status.HTTP_403_FORBIDDEN
            )

        refresh = RefreshToken.for_user(user)
        user_data = UserSerializer(user).data
        # Ensure role reflects Django staff status as the authoritative source
        user_data['role'] = 'admin' if user.is_staff else 'user'

        return Response({
            'success': True,
            'access': str(refresh.access_token),
            'refresh': str(refresh),
            'user': user_data,
        }, status=status.HTTP_200_OK)


class LogoutView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        refresh_token = request.data.get('refresh')
        if not refresh_token:
            return Response(
                {'detail': 'Refresh token is required.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            token = RefreshToken(refresh_token)
            if str(token.get('user_id')) != str(request.user.pk):
                return Response(
                    {'detail': 'You can only revoke your own refresh token.'},
                    status=status.HTTP_403_FORBIDDEN,
                )
            token.blacklist()
        except TokenError:
            return Response(
                {'detail': 'Invalid or expired refresh token.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        return Response(status=status.HTTP_204_NO_CONTENT)


# ── Forgot / Reset Password ──────────────────────────────────────────────────
class ForgotPasswordView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'auth'

    def post(self, request):
        email = request.data.get('email', '').strip()

        user = User.objects.filter(email__iexact=email).first()

        if user:
            uid = urlsafe_base64_encode(force_bytes(user.pk))
            token = password_reset_token_generator.make_token(user)

            try:
                send_password_reset_email.delay(user.pk, uid, token)
            except Exception as exc:
                logger.error('Password reset task could not be queued for user %s: %s', user.pk, exc)
                # Do not raise — keep same generic response to prevent user enumeration

        # Always return the same response regardless of whether user exists (anti-enumeration)
        return Response(
            {'message': 'If an account exists with this email, a reset link has been sent.'},
            status=status.HTTP_200_OK
        )


class VerifyEmailView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def get(self, request):
        uidb64 = request.query_params.get('uid')
        token = request.query_params.get('token')

        if not uidb64 or not token:
            return Response(
                {'error': 'Invalid verification link.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            uid = force_str(urlsafe_base64_decode(uidb64))
            user = User.objects.get(pk=uid)
        except (User.DoesNotExist, ValueError, TypeError, OverflowError):
            return Response(
                {'error': 'Invalid or expired verification link.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if user.is_active:
            # The token embeds is_active, so it stops validating after first use.
            # Re-opening the link should not look like an error.
            return Response(
                {'message': 'This email is already verified. You can log in.'},
                status=status.HTTP_200_OK,
            )

        token_valid = (
            email_verification_token_generator.check_token(user, token)
            # Backward compatibility: links emailed before the dedicated
            # verification generator existed were signed with the reset generator.
            or password_reset_token_generator.check_token(user, token)
        )
        if not token_valid:
            return Response(
                {'error': 'Invalid or expired verification link.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        user.is_active = True
        user.save(update_fields=['is_active'])

        return Response(
            {'message': 'Email verified successfully. You can now log in.'},
            status=status.HTTP_200_OK,
        )


class ResetPasswordView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'auth'

    def post(self, request):
        uidb64 = request.data.get('uid')
        token = request.data.get('token')
        new_password = request.data.get('new_password')

        if not uidb64 or not token or not new_password:
            return Response(
                {"error": "Missing required fields."},
                status=status.HTTP_400_BAD_REQUEST
            )

        try:
            uid = force_str(urlsafe_base64_decode(uidb64))
            user = User.objects.get(pk=uid)
        except (User.DoesNotExist, ValueError, TypeError, OverflowError):
            return Response(
                {"error": "Invalid or expired reset link."},
                status=status.HTTP_400_BAD_REQUEST
            )

        if not password_reset_token_generator.check_token(user, token):
            return Response(
                {"error": "Invalid or expired reset link."},
                status=status.HTTP_400_BAD_REQUEST
            )
        try:
            validate_password(new_password, user)
        except ValidationError as e:
            return Response(
                {"error": e.messages},
                status=status.HTTP_400_BAD_REQUEST
            )

        user.set_password(new_password)
        user.save()
        revoke_user_refresh_tokens(user)

        return Response(
            {"message": "Password updated successfully."},
            status=status.HTTP_200_OK
        )


# ── Profile & Password Management ───────────────────────────────────────────
class UserProfileView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        serializer = UserSerializer(request.user)
        return Response(serializer.data, status=status.HTTP_200_OK)

    def patch(self, request):
        user = request.user
        data = request.data

        first_name = data.get('first_name')
        last_name = data.get('last_name')
        email = data.get('email')

        if email is not None:
            email = email.strip()
            if email and User.objects.exclude(pk=user.pk).filter(email__iexact=email).exists():
                return Response(
                    {'error': 'An account with this email address already exists.'},
                    status=status.HTTP_400_BAD_REQUEST
                )
            user.email = email

        if first_name is not None:
            user.first_name = first_name.strip()

        if last_name is not None:
            user.last_name = last_name.strip()

        user.save()
        return Response({
            'message': 'Profile updated successfully',
            'user': UserSerializer(user).data
        }, status=status.HTTP_200_OK)


class ChangePasswordView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        user = request.user
        current_password = request.data.get('current_password', '')
        new_password = request.data.get('new_password', '')
        confirm_password = request.data.get('confirm_password', '')

        if not current_password or not new_password or not confirm_password:
            return Response(
                {'error': 'All password fields are required.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        if not user.check_password(current_password):
            return Response(
                {'error': 'Current password is incorrect.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        if new_password != confirm_password:
            return Response(
                {'error': 'New password and confirm password do not match.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        try:
            validate_password(new_password, user)
        except ValidationError as e:
            return Response(
                {'error': e.messages if isinstance(e.messages, list) else [str(e)]},
                status=status.HTTP_400_BAD_REQUEST
            )

        user.set_password(new_password)
        user.save()
        revoke_user_refresh_tokens(user)

        return Response(
            {'message': 'Password changed successfully.'},
            status=status.HTTP_200_OK
        )


class CheckUsernameView(APIView):
    """Public: lets the signup form show whether a username is free."""
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'username_check'

    def get(self, request):
        username = request.query_params.get('username', '').strip()
        if len(username) < 3 or len(username) > 150:
            return Response(
                {'error': 'Username must be between 3 and 150 characters.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        taken = User.objects.filter(username__iexact=username).exists()
        return Response({'available': not taken})
