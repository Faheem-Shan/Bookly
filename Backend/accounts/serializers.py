from rest_framework import serializers
from django.contrib.auth.models import User
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from .models import Profile

class RegisterSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True)
    # Email is required and must be unique: password reset looks users up by
    # email, so duplicate addresses would make reset links ambiguous.
    email = serializers.EmailField(required=True, allow_blank=False)

    class Meta:
        model = User
        fields = ['id', 'username', 'email', 'password']

    def validate_email(self, value):
        value = value.strip()
        if User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError('An account with this email address already exists.')
        return value

    def validate(self, attrs):
        # Run Django's AUTH_PASSWORD_VALIDATORS (length, common, numeric, similarity)
        candidate = User(username=attrs.get('username', ''), email=attrs.get('email', ''))
        try:
            validate_password(attrs.get('password', ''), candidate)
        except DjangoValidationError as exc:
            raise serializers.ValidationError({'password': list(exc.messages)})
        return attrs

    def create(self, validated_data):
        user = User.objects.create_user(
            username=validated_data['username'],
            email=validated_data.get('email', ''),
            password=validated_data['password']
        )
        return user


class UserSerializer(serializers.ModelSerializer):
    role = serializers.SerializerMethodField()
    is_blocked = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = ['id', 'username', 'email', 'first_name', 'last_name', 'role', 'is_blocked', 'date_joined']

    def get_role(self, obj):
        # First priority: Check Django's built-in staff/superuser status
        if obj.is_superuser or obj.is_staff:
            return "admin"

        # Second priority: Check the Profile model if it exists
        profile = getattr(obj, 'profile', None)
        if profile:
            return profile.role

        return "user"

    def get_is_blocked(self, obj):
        profile = getattr(obj, 'profile', None)
        if profile:
            return profile.is_blocked
        return False # Admins/Users without profiles aren't blocked by default
