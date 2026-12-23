from django.urls import path
from .views import CreateRazorpayOrder, VerifyAndPlaceOrderView, PlaceOrderCODView, OrderListView

urlpatterns = [
    # Step 1: Create Razorpay order (server-side amount calculation)
    path('create-payment/', CreateRazorpayOrder.as_view(), name='create-razorpay-order'),
    # Step 2: Verify Razorpay signature and place order (atomic, with stock deduction)
    path('verify-payment/', VerifyAndPlaceOrderView.as_view(), name='verify-razorpay-payment'),
    # COD orders
    path('place-cod/', PlaceOrderCODView.as_view(), name='place-cod-order'),
    # Order history
    path('', OrderListView.as_view(), name='order-list'),
]
