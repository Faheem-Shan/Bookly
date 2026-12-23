from django.contrib.auth.tokens import PasswordResetTokenGenerator
from rest_framework_simplejwt.token_blacklist.models import (
    BlacklistedToken,
    OutstandingToken,
)


def revoke_user_refresh_tokens(user):
    for outstanding_token in OutstandingToken.objects.filter(user=user).iterator():
        BlacklistedToken.objects.get_or_create(token=outstanding_token)


class EmailVerificationTokenGenerator(PasswordResetTokenGenerator):
    """
    Separate generator for email-verification links.

    A distinct key_salt means a verification token can never be replayed as a
    password-reset token (and vice versa). Including is_active in the hash makes
    the link single-use: once the account is activated the token stops validating.
    """
    key_salt = 'accounts.tokens.EmailVerificationTokenGenerator'

    def _make_hash_value(self, user, timestamp):
        return f'{super()._make_hash_value(user, timestamp)}{user.is_active}'


password_reset_token_generator = PasswordResetTokenGenerator()
email_verification_token_generator = EmailVerificationTokenGenerator()
