import logging
from decimal import Decimal
from celery import shared_task
from django.conf import settings
from django.core.mail import EmailMultiAlternatives
from django.utils.html import escape, strip_tags

logger = logging.getLogger(__name__)


@shared_task(bind=True, max_retries=3, default_retry_delay=60)
def send_order_confirmation_email(self, order_id):
    """
    Celery task: Sends order confirmation email to the customer when order is placed.
    """
    from .models import Order
    try:
        order = Order.objects.select_related('user').prefetch_related('items__product').get(id=order_id)
    except Order.DoesNotExist:
        logger.error(f"[Celery] Order #{order_id} not found for confirmation email.")
        return f"Order #{order_id} not found."

    recipient_email = order.user.email
    if not recipient_email:
        logger.warning(f"[Celery] User {order.user.username} has no email address.")
        return f"No email for user of order #{order_id}."

    order_num = f"ORD-{10000 + order.id}"
    # Escape user-controlled values before interpolating them into HTML.
    customer_name = escape(order.shipping_full_name or order.user.get_full_name() or order.user.username)

    # Build items HTML table
    items_rows_html = ""
    for item in order.items.all():
        title = escape(item.product_title or (item.product.title if item.product else 'Book'))
        item_total = item.price * item.quantity
        items_rows_html += f"""
        <tr>
            <td style="padding: 12px; border-bottom: 1px solid #edf2f7; font-size: 14px; color: #2d3748;">
                <strong>{title}</strong>
            </td>
            <td style="padding: 12px; border-bottom: 1px solid #edf2f7; text-align: center; font-size: 14px; color: #4a5568;">
                {item.quantity}
            </td>
            <td style="padding: 12px; border-bottom: 1px solid #edf2f7; text-align: right; font-size: 14px; color: #2d3748; font-weight: 600;">
                ₹{item_total:.2f}
            </td>
        </tr>
        """

    payment_method_str = "Online (Razorpay)" if order.is_online_payment else "Cash on Delivery (COD)"
    address_str = escape(f"{order.shipping_address_line1}, {order.shipping_city}, {order.shipping_state} - {order.shipping_pincode}") if order.shipping_address_line1 else "Standard Delivery Address"

    html_content = f"""
    <!DOCTYPE html>
    <html>
    <head>
        <meta charset="utf-8">
        <style>
            body {{ font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f7fafc; margin: 0; padding: 20px; }}
            .container {{ max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 6px rgba(0,0,0,0.05); }}
            .header {{ background: linear-gradient(135deg, #1e293b 0%, #0f172a 100%); color: #ffffff; padding: 32px 24px; text-align: center; }}
            .header h1 {{ margin: 0; font-size: 24px; font-weight: 700; letter-spacing: -0.5px; }}
            .header p {{ margin: 8px 0 0 0; color: #94a3b8; font-size: 14px; }}
            .content {{ padding: 32px 24px; }}
            .badge {{ display: inline-block; background-color: #ecfdf5; color: #047857; font-weight: 700; font-size: 12px; padding: 4px 10px; border-radius: 9999px; border: 1px solid #a7f3d0; margin-bottom: 16px; }}
            .table {{ width: 100%; border-collapse: collapse; margin-top: 16px; margin-bottom: 24px; }}
            .table th {{ background-color: #f8fafc; padding: 10px 12px; text-align: left; font-size: 12px; font-weight: 700; text-transform: uppercase; color: #64748b; letter-spacing: 0.5px; }}
            .total-box {{ background-color: #f8fafc; border-radius: 8px; padding: 16px; margin-top: 16px; }}
            .footer {{ text-align: center; padding: 24px; font-size: 12px; color: #94a3b8; background-color: #f8fafc; border-top: 1px solid #f1f5f9; }}
        </style>
    </head>
    <body>
        <div class="container">
            <div class="header">
                <h1>📚 Bookstore</h1>
                <p>Thank you for your order!</p>
            </div>
            <div class="content">
                <span class="badge">Order Confirmed</span>
                <h2 style="margin: 0 0 8px 0; font-size: 18px; color: #1e293b;">Hi {customer_name},</h2>
                <p style="color: #4a5568; font-size: 14px; line-height: 1.6; margin: 0 0 20px 0;">
                    Your order <strong>{order_num}</strong> has been successfully placed. We are preparing it for shipment!
                </p>

                <div style="background-color: #f8fafc; border-left: 4px solid #3b82f6; padding: 12px 16px; margin-bottom: 24px; border-radius: 4px;">
                    <p style="margin: 0; font-size: 13px; color: #334155;"><strong>Order Number:</strong> {order_num}</p>
                    <p style="margin: 4px 0 0 0; font-size: 13px; color: #334155;"><strong>Payment Method:</strong> {payment_method_str}</p>
                    <p style="margin: 4px 0 0 0; font-size: 13px; color: #334155;"><strong>Delivery Address:</strong> {address_str}</p>
                </div>

                <h3 style="font-size: 14px; text-transform: uppercase; letter-spacing: 0.5px; color: #64748b; margin-bottom: 8px;">Order Summary</h3>
                <table class="table">
                    <thead>
                        <tr>
                            <th>Item</th>
                            <th style="text-align: center;">Qty</th>
                            <th style="text-align: right;">Price</th>
                        </tr>
                    </thead>
                    <tbody>
                        {items_rows_html}
                    </tbody>
                </table>

                <div class="total-box">
                    <div style="display: flex; justify-content: space-between; font-size: 16px; font-weight: 700; color: #0f172a;">
                        <span>Total Paid / Payable:</span>
                        <span>₹{order.total_price:.2f}</span>
                    </div>
                </div>

                <div style="text-align: center; margin-top: 32px;">
                    <a href="{settings.FRONTEND_BASE_URL}/my-orders" style="background-color: #0f172a; color: #ffffff; text-decoration: none; padding: 12px 28px; border-radius: 8px; font-weight: 600; font-size: 14px; display: inline-block;">
                        Track Order Online
                    </a>
                </div>
            </div>
            <div class="footer">
                <p style="margin: 0;">If you have questions, reply directly to this email.</p>
                <p style="margin: 4px 0 0 0;">&copy; Bookstore Inc. All rights reserved.</p>
            </div>
        </div>
    </body>
    </html>
    """

    plain_text = strip_tags(html_content)
    subject = f"Order Confirmed: {order_num} - Bookstore"

    try:
        msg = EmailMultiAlternatives(
            subject=subject,
            body=plain_text,
            from_email=settings.DEFAULT_FROM_EMAIL or 'noreply@bookstore.com',
            to=[recipient_email]
        )
        msg.attach_alternative(html_content, "text/html")
        msg.send()
        logger.info(f"[Celery] Successfully sent order confirmation email for Order #{order_id} to {recipient_email}")
        return f"Confirmation sent to {recipient_email}"
    except Exception as exc:
        logger.error(f"[Celery] Error sending order confirmation email for Order #{order_id}: {exc}")
        raise self.retry(exc=exc)


@shared_task(bind=True, max_retries=3, default_retry_delay=60)
def send_order_status_email(self, order_id, new_status):
    """
    Celery task: Sends email notification when order status changes (SHIPPED, DELIVERED, CANCELLED).
    """
    from .models import Order
    try:
        order = Order.objects.select_related('user').get(id=order_id)
    except Order.DoesNotExist:
        logger.error(f"[Celery] Order #{order_id} not found for status email.")
        return f"Order #{order_id} not found."

    recipient_email = order.user.email
    if not recipient_email:
        return f"No email for user of order #{order_id}."

    order_num = f"ORD-{10000 + order.id}"
    customer_name = escape(order.shipping_full_name or order.user.get_full_name() or order.user.username)
    status_upper = str(new_status).upper()

    # Dynamic styling & copy based on status
    if status_upper in ['SHIPPED', 'OUT FOR DELIVERY']:
        status_title = "🚚 Your Order is on the Way!"
        status_badge = "Shipped"
        badge_bg = "#eff6ff"
        badge_color = "#1d4ed8"
        status_message = f"Great news! Your order <strong>{order_num}</strong> has been shipped and is heading your way."
    elif status_upper in ['DELIVERED']:
        status_title = "🎉 Your Order Has Been Delivered!"
        status_badge = "Delivered"
        badge_bg = "#ecfdf5"
        badge_color = "#047857"
        status_message = f"Your order <strong>{order_num}</strong> has been delivered. We hope you enjoy your books!"
    elif status_upper in ['CANCELLED']:
        status_title = "Order Cancelled"
        status_badge = "Cancelled"
        badge_bg = "#fef2f2"
        badge_color = "#b91c1c"
        status_message = f"Your order <strong>{order_num}</strong> has been cancelled. If this was a mistake, please reach out to us."
    else:
        status_title = escape(f"Order Status Update: {new_status}")
        status_badge = escape(str(new_status).capitalize())
        badge_bg = "#f3f4f6"
        badge_color = "#374151"
        status_message = f"The status of your order <strong>{order_num}</strong> has been updated to <strong>{escape(new_status)}</strong>."

    html_content = f"""
    <!DOCTYPE html>
    <html>
    <head>
        <meta charset="utf-8">
        <style>
            body {{ font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f7fafc; margin: 0; padding: 20px; }}
            .container {{ max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 6px rgba(0,0,0,0.05); }}
            .header {{ background: linear-gradient(135deg, #1e293b 0%, #0f172a 100%); color: #ffffff; padding: 32px 24px; text-align: center; }}
            .header h1 {{ margin: 0; font-size: 24px; font-weight: 700; }}
            .content {{ padding: 32px 24px; }}
            .badge {{ display: inline-block; background-color: {badge_bg}; color: {badge_color}; font-weight: 700; font-size: 13px; padding: 6px 14px; border-radius: 9999px; margin-bottom: 16px; }}
            .footer {{ text-align: center; padding: 24px; font-size: 12px; color: #94a3b8; background-color: #f8fafc; border-top: 1px solid #f1f5f9; }}
        </style>
    </head>
    <body>
        <div class="container">
            <div class="header">
                <h1>📚 Bookstore</h1>
            </div>
            <div class="content">
                <span class="badge">{status_badge}</span>
                <h2 style="margin: 0 0 12px 0; font-size: 20px; color: #1e293b;">{status_title}</h2>
                <p style="color: #4a5568; font-size: 15px; line-height: 1.6; margin: 0 0 20px 0;">
                    Hi {customer_name},<br/><br/>
                    {status_message}
                </p>

                <div style="background-color: #f8fafc; border-radius: 8px; padding: 16px; margin: 24px 0;">
                    <p style="margin: 0; font-size: 14px; color: #334155;"><strong>Order ID:</strong> {order_num}</p>
                    <p style="margin: 6px 0 0 0; font-size: 14px; color: #334155;"><strong>Total:</strong> ₹{order.total_price:.2f}</p>
                </div>

                <div style="text-align: center; margin-top: 28px;">
                    <a href="{settings.FRONTEND_BASE_URL}/my-orders" style="background-color: #0f172a; color: #ffffff; text-decoration: none; padding: 12px 28px; border-radius: 8px; font-weight: 600; font-size: 14px; display: inline-block;">
                        View Order Details
                    </a>
                </div>
            </div>
            <div class="footer">
                <p style="margin: 0;">Thank you for shopping with Bookstore!</p>
                <p style="margin: 4px 0 0 0;">&copy; Bookstore Inc. All rights reserved.</p>
            </div>
        </div>
    </body>
    </html>
    """

    plain_text = strip_tags(html_content)
    subject = f"Update on {order_num}: {status_badge} - Bookstore"

    try:
        msg = EmailMultiAlternatives(
            subject=subject,
            body=plain_text,
            from_email=settings.DEFAULT_FROM_EMAIL or 'noreply@bookstore.com',
            to=[recipient_email]
        )
        msg.attach_alternative(html_content, "text/html")
        msg.send()
        logger.info(f"[Celery] Successfully sent status email ({new_status}) for Order #{order_id} to {recipient_email}")
        return f"Status email ({new_status}) sent to {recipient_email}"
    except Exception as exc:
        logger.error(f"[Celery] Error sending status email for Order #{order_id}: {exc}")
        raise self.retry(exc=exc)
