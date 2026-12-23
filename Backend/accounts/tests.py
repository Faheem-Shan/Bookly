import re

from django.contrib.auth.models import User
from django.core import mail
from django.urls import reverse
from django.utils.encoding import force_bytes
from django.utils.http import urlsafe_base64_encode
from rest_framework import status
from rest_framework.test import APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from accounts.token_utils import (
    email_verification_token_generator,
    password_reset_token_generator,
)
from bookstore_backend.test_utils import jwt_client, make_admin, make_user


def _link_params(body):
    uid = re.search(r'uid=([^&\s]+)', body).group(1)
    token = re.search(r'token=([^&\s]+)', body).group(1)
    return uid, token


class RegistrationTests(APITestCase):
    url = reverse('register')

    def test_user_registration(self):
        """Original test: a visitor can create an account."""
        data = {
            "username": "tester",
            "email": "test@example.com",
            "password": "StrongPassword123",
        }
        response = self.client.post(self.url, data)
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(User.objects.count(), 1)
        self.assertEqual(User.objects.get().username, 'tester')

    def test_registration_creates_inactive_user_and_sends_verification_email(self):
        response = self.client.post(self.url, {'username': 'newbie', 'email': 'n@example.com', 'password': 'Sup3r!Secret'})
        self.assertEqual(response.status_code, 201)
        user = User.objects.get(username='newbie')
        self.assertFalse(user.is_active)
        self.assertTrue(hasattr(user, 'profile'))
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn('/verify-email?uid=', mail.outbox[0].body)

    def test_weak_password_rejected(self):
        response = self.client.post(self.url, {'username': 'weak', 'email': 'w@example.com', 'password': '12345678'})
        self.assertEqual(response.status_code, 400)
        self.assertIn('password', response.data)
        self.assertFalse(User.objects.filter(username='weak').exists())

    def test_duplicate_email_rejected_case_insensitive(self):
        make_user('first', email='dup@example.com')
        response = self.client.post(self.url, {'username': 'second', 'email': 'DUP@example.com', 'password': 'Sup3r!Secret'})
        self.assertEqual(response.status_code, 400)
        self.assertIn('email', response.data)

    def test_missing_email_rejected(self):
        response = self.client.post(self.url, {'username': 'noemail', 'password': 'Sup3r!Secret'})
        self.assertEqual(response.status_code, 400)
        self.assertIn('email', response.data)

    def test_duplicate_username_rejected(self):
        make_user('taken')
        response = self.client.post(self.url, {'username': 'taken', 'email': 'x@example.com', 'password': 'Sup3r!Secret'})
        self.assertEqual(response.status_code, 400)
        self.assertIn('username', response.data)


class EmailVerificationTests(APITestCase):
    def setUp(self):
        self.user = make_user('pending', is_active=False)
        self.uid = urlsafe_base64_encode(force_bytes(self.user.pk))

    def test_valid_link_activates_and_is_single_use(self):
        token = email_verification_token_generator.make_token(self.user)
        url = reverse('verify-email')
        response = self.client.get(url, {'uid': self.uid, 'token': token})
        self.assertEqual(response.status_code, 200)
        self.user.refresh_from_db()
        self.assertTrue(self.user.is_active)
        # Token no longer validates once the account is active
        self.assertFalse(email_verification_token_generator.check_token(self.user, token))
        again = self.client.get(url, {'uid': self.uid, 'token': token})
        self.assertEqual(again.status_code, 200)
        self.assertIn('already verified', again.data['message'])

    def test_invalid_token_rejected(self):
        response = self.client.get(reverse('verify-email'), {'uid': self.uid, 'token': 'bogus-token'})
        self.assertEqual(response.status_code, 400)
        self.user.refresh_from_db()
        self.assertFalse(self.user.is_active)

    def test_legacy_reset_generator_link_still_verifies(self):
        legacy = password_reset_token_generator.make_token(self.user)
        response = self.client.get(reverse('verify-email'), {'uid': self.uid, 'token': legacy})
        self.assertEqual(response.status_code, 200)
        self.user.refresh_from_db()
        self.assertTrue(self.user.is_active)

    def test_verification_token_cannot_reset_password(self):
        token = email_verification_token_generator.make_token(self.user)
        response = self.client.post(reverse('reset-password'), {
            'uid': self.uid, 'token': token, 'new_password': 'N3w!Passw0rd',
        })
        self.assertEqual(response.status_code, 400)


class LoginLogoutTests(APITestCase):
    def setUp(self):
        self.password = 'Str0ng!Passw0rd'
        self.user = make_user('reader', password=self.password)

    def login(self, username='reader', password=None):
        return self.client.post(reverse('login'), {'username': username, 'password': password or self.password})

    def test_login_success_returns_tokens_and_role(self):
        response = self.login()
        self.assertEqual(response.status_code, 200)
        self.assertIn('access', response.data)
        self.assertIn('refresh', response.data)
        self.assertEqual(response.data['user']['role'], 'user')

    def test_admin_login_role(self):
        make_admin('boss')
        response = self.client.post(reverse('login'), {'username': 'boss', 'password': 'Adm1n!Passw0rd'})
        self.assertEqual(response.data['user']['role'], 'admin')

    def test_wrong_password_401(self):
        self.assertEqual(self.login(password='wrong').status_code, 401)

    def test_missing_fields_400(self):
        self.assertEqual(self.client.post(reverse('login'), {'username': 'reader'}).status_code, 400)

    def test_unverified_user_told_to_verify(self):
        make_user('unverified', password=self.password, is_active=False)
        response = self.login('unverified')
        self.assertEqual(response.status_code, 403)
        self.assertIn('verify', response.data['message'].lower())
        # Wrong password must not reveal the unverified state
        self.assertEqual(self.login('unverified', 'wrong').status_code, 401)

    def test_blocked_user_cannot_login(self):
        self.user.profile.is_blocked = True
        self.user.profile.save()
        self.assertEqual(self.login().status_code, 403)

    def test_blocked_user_existing_access_token_rejected(self):
        client = jwt_client(self.user)
        self.assertEqual(client.get('/api/cart/').status_code, 200)
        self.user.profile.is_blocked = True
        self.user.profile.save()
        self.assertEqual(client.get('/api/cart/').status_code, 401)

    def test_refresh_rotates_and_logout_blacklists(self):
        tokens = self.login().data
        refreshed = self.client.post(reverse('token_refresh'), {'refresh': tokens['refresh']})
        self.assertEqual(refreshed.status_code, 200)
        # ROTATE_REFRESH_TOKENS: a new refresh token is issued and the old one is blacklisted
        self.assertIn('refresh', refreshed.data)
        self.assertEqual(self.client.post(reverse('token_refresh'), {'refresh': tokens['refresh']}).status_code, 401)

        new_refresh = refreshed.data['refresh']
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {refreshed.data['access']}")
        self.assertEqual(self.client.post(reverse('logout'), {'refresh': new_refresh}).status_code, 204)
        self.client.credentials()
        self.assertEqual(self.client.post(reverse('token_refresh'), {'refresh': new_refresh}).status_code, 401)

    def test_cannot_revoke_someone_elses_refresh_token(self):
        other = make_user('other')
        other_refresh = str(RefreshToken.for_user(other))
        response = jwt_client(self.user).post(reverse('logout'), {'refresh': other_refresh})
        self.assertEqual(response.status_code, 403)

    def test_logout_requires_auth(self):
        self.assertEqual(self.client.post(reverse('logout'), {'refresh': 'x'}).status_code, 401)


class PasswordResetTests(APITestCase):
    def setUp(self):
        self.user = make_user('forgetful', email='forgetful@example.com')

    def test_full_reset_flow_from_email_link(self):
        response = self.client.post(reverse('forgot-password'), {'email': 'FORGETFUL@example.com'})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn('/reset-password?uid=', mail.outbox[0].body)
        self.assertNotIn('1 hour', mail.outbox[0].body)  # expiry text matches PASSWORD_RESET_TIMEOUT
        uid, token = _link_params(mail.outbox[0].body)

        reset = self.client.post(reverse('reset-password'), {'uid': uid, 'token': token, 'new_password': 'Br4nd!NewPass'})
        self.assertEqual(reset.status_code, 200)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password('Br4nd!NewPass'))
        # Link is single-use: password hash changed so the token is invalid now
        reuse = self.client.post(reverse('reset-password'), {'uid': uid, 'token': token, 'new_password': 'An0ther!Pass'})
        self.assertEqual(reuse.status_code, 400)

    def test_unknown_email_same_response_no_mail(self):
        response = self.client.post(reverse('forgot-password'), {'email': 'nobody@example.com'})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(mail.outbox), 0)

    def test_weak_new_password_rejected(self):
        uid = urlsafe_base64_encode(force_bytes(self.user.pk))
        token = password_reset_token_generator.make_token(self.user)
        response = self.client.post(reverse('reset-password'), {'uid': uid, 'token': token, 'new_password': 'password'})
        self.assertEqual(response.status_code, 400)

    def test_garbage_uid_rejected(self):
        response = self.client.post(reverse('reset-password'), {'uid': '!!!', 'token': 'x', 'new_password': 'Br4nd!NewPass'})
        self.assertEqual(response.status_code, 400)


class ProfileAndPasswordTests(APITestCase):
    def setUp(self):
        self.user = make_user('me', password='Str0ng!Passw0rd')
        self.client = jwt_client(self.user)

    def test_get_and_patch_profile(self):
        self.assertEqual(self.client.get(reverse('user-profile')).data['username'], 'me')
        response = self.client.patch(reverse('user-profile'), {'first_name': ' Asha ', 'email': 'new@example.com'})
        self.assertEqual(response.status_code, 200)
        self.user.refresh_from_db()
        self.assertEqual(self.user.first_name, 'Asha')
        self.assertEqual(self.user.email, 'new@example.com')

    def test_profile_email_must_be_unique(self):
        make_user('other', email='taken@example.com')
        response = self.client.patch(reverse('user-profile'), {'email': 'Taken@example.com'})
        self.assertEqual(response.status_code, 400)

    def test_change_password_rules(self):
        url = reverse('change-password')
        self.assertEqual(self.client.post(url, {'current_password': 'bad', 'new_password': 'N3w!Passw0rd', 'confirm_password': 'N3w!Passw0rd'}).status_code, 400)
        self.assertEqual(self.client.post(url, {'current_password': 'Str0ng!Passw0rd', 'new_password': 'N3w!Passw0rd', 'confirm_password': 'different'}).status_code, 400)
        ok = self.client.post(url, {'current_password': 'Str0ng!Passw0rd', 'new_password': 'N3w!Passw0rd', 'confirm_password': 'N3w!Passw0rd'})
        self.assertEqual(ok.status_code, 200)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password('N3w!Passw0rd'))

    def test_profile_requires_auth(self):
        self.client.credentials()
        self.assertEqual(self.client.get(reverse('user-profile')).status_code, 401)


class CheckUsernameTests(APITestCase):
    def test_available_taken_and_invalid(self):
        make_user('Existing')
        url = reverse('check-username')
        self.assertTrue(self.client.get(url, {'username': 'fresh_name'}).data['available'])
        self.assertFalse(self.client.get(url, {'username': 'existing'}).data['available'])
        self.assertEqual(self.client.get(url, {'username': 'ab'}).status_code, 400)
