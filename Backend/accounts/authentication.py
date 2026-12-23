from rest_framework.exceptions import AuthenticationFailed
from rest_framework_simplejwt.authentication import JWTAuthentication


class ActiveUserJWTAuthentication(JWTAuthentication):
    """
    JWT authentication that also rejects blocked users.

    simplejwt already rejects inactive users, but `Profile.is_blocked` was only
    checked at login, so an access token issued before an admin blocked the
    account kept working until it expired (up to ACCESS_TOKEN_LIFETIME).
    """

    def get_user(self, validated_token):
        user = super().get_user(validated_token)
        profile = getattr(user, 'profile', None)
        if profile is not None and profile.is_blocked:
            raise AuthenticationFailed('Your account is blocked. Contact support.', code='user_blocked')
        return user
