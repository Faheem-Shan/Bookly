from django.urls import path

from .views import BookAssistantView

urlpatterns = [
    path('chat/', BookAssistantView.as_view(), name='book-assistant-chat'),
]
