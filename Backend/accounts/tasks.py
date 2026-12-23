import logging

from celery import shared_task
from django.conf import settings
from django.core.mail import send_mail

logger = logging.getLogger(__name__)


def _reset_link_lifetime():
    """Human-readable PASSWORD_RESET_TIMEOUT, so the email never misstates expiry."""
    seconds = int(getattr(settings, 'PASSWORD_RESET_TIMEOUT', 259200))
    if seconds % 86400 == 0:
        days = seconds // 86400
        return f'{days} day' + ('s' if days != 1 else '')
    hours = max(1, seconds // 3600)
    return f'{hours} hour' + ('s' if hours != 1 else '')


@shared_task(bind=True, max_retries=3, default_retry_delay=60)
def send_verification_email(self, user_id, uid, token):
    from django.contrib.auth.models import User

    try:
        user = User.objects.get(pk=user_id)
    except User.DoesNotExist:
        logger.error('Verification email user %s no longer exists.', user_id)
        return 'User not found.'

    frontend_url = settings.FRONTEND_BASE_URL.rstrip('/')
    verification_link = f'{frontend_url}/verify-email?uid={uid}&token={token}'

    try:
        send_mail(
            'Verify your Bookly account',
            (
                f'Hi {user.username},\n\n'
                f'Click the link below to verify your account:\n{verification_link}\n\n'
                'If you did not create this account, please ignore this email.'
            ),
            settings.DEFAULT_FROM_EMAIL,
            [user.email],
            fail_silently=False,
        )
        logger.info('Verification email queued for delivery to user %s.', user_id)
        return 'Verification email sent.'
    except Exception as exc:
        logger.exception('Verification email failed for user %s.', user_id)
        raise self.retry(exc=exc)


@shared_task(bind=True, max_retries=3, default_retry_delay=60)
def send_password_reset_email(self, user_id, uid, token):
    from django.contrib.auth.models import User

    try:
        user = User.objects.get(pk=user_id)
    except User.DoesNotExist:
        logger.error('Password reset email user %s no longer exists.', user_id)
        return 'User not found.'

    frontend_url = settings.FRONTEND_BASE_URL.rstrip('/')
    reset_link = f'{frontend_url}/reset-password?uid={uid}&token={token}'

    try:
        send_mail(
            'Password Reset Request - Bookly',
            (
                f'Hi {user.username},\n\n'
                f'Click the link below to reset your password:\n{reset_link}\n\n'
                'If you did not request this, please ignore this email. '
                f'This link will expire in {_reset_link_lifetime()} for your security.'
            ),
            settings.DEFAULT_FROM_EMAIL,
            [user.email],
            fail_silently=False,
        )
        logger.info('Password reset email queued for delivery to user %s.', user_id)
        return 'Password reset email sent.'
    except Exception as exc:
        logger.exception('Password reset email failed for user %s.', user_id)
        raise self.retry(exc=exc)