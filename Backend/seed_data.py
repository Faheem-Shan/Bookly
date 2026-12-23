# import django
# import os

# os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'bookstore_backend.settings')
# django.setup()

# from products.models import Category, Product

# # Create categories
# cats = {}
# for name in ['English', 'Malayalam', 'Hindi', 'Tamil']:
#     c, _ = Category.objects.get_or_create(name=name)
#     cats[name] = c
#     print(f'Category: {name}')

# # Seed products
# books = [
#     {'title': 'Dracula', 'author': 'Bram Stoker', 'category': 'English', 'description': 'A gothic horror classic that tells the tale of Count Dracula.', 'price': 350, 'offer_price': 210, 'popular': True, 'stock': True},
#     {'title': 'Frankenstein', 'author': 'Mary Shelley', 'category': 'English', 'description': 'A scientist creates life, only to be horrified by his own creation.', 'price': 380, 'offer_price': 230, 'popular': True, 'stock': True},
#     {'title': 'The Alchemist', 'author': 'Paulo Coelho', 'category': 'English', 'description': 'A journey of self-discovery and destiny across the world.', 'price': 299, 'offer_price': 199, 'popular': True, 'stock': True},
#     {'title': 'Harry Potter', 'author': 'J.K. Rowling', 'category': 'English', 'description': 'A young wizard discovers a magical world full of wonder.', 'price': 499, 'offer_price': 349, 'popular': True, 'stock': True},
#     {'title': '1984', 'author': 'George Orwell', 'category': 'English', 'description': 'A dystopian novel about totalitarianism and surveillance.', 'price': 299, 'offer_price': 179, 'popular': False, 'stock': True},
#     {'title': 'To Kill a Mockingbird', 'author': 'Harper Lee', 'category': 'English', 'description': 'A powerful story of racial injustice in the American South.', 'price': 349, 'offer_price': 249, 'popular': False, 'stock': True},
#     {'title': 'Aadujeevitham', 'author': 'Benyamin', 'category': 'Malayalam', 'description': 'A harrowing story of survival in the Arabian desert.', 'price': 350, 'offer_price': 250, 'popular': True, 'stock': True},
#     {'title': 'Manju', 'author': 'Perumbadavam Sreedharan', 'category': 'Malayalam', 'description': 'A classic Malayalam novel about love and sacrifice.', 'price': 199, 'offer_price': 149, 'popular': False, 'stock': True},
#     {'title': 'Chemmeen', 'author': 'Thakazhi Sivasankara Pillai', 'category': 'Malayalam', 'description': 'A legendary love story set among the fishing community of Kerala.', 'price': 249, 'offer_price': 179, 'popular': True, 'stock': True},
#     {'title': 'Godan', 'author': 'Munshi Premchand', 'category': 'Hindi', 'description': 'A masterpiece about rural poverty and social injustice.', 'price': 249, 'offer_price': 175, 'popular': False, 'stock': True},
#     {'title': 'Guide', 'author': 'R.K. Narayan', 'category': 'Tamil', 'description': 'A railway guide becomes an unlikely spiritual leader.', 'price': 299, 'offer_price': 199, 'popular': True, 'stock': True},
#     {'title': 'Wings of Fire', 'author': 'A.P.J. Abdul Kalam', 'category': 'English', 'description': 'The inspiring autobiography of Indias missile man.', 'price': 299, 'offer_price': 199, 'popular': True, 'stock': True},
# ]

# for b in books:
#     p, created = Product.objects.get_or_create(
#         title=b['title'],
#         defaults={
#             'author': b['author'],
#             'category': cats[b['category']],
#             'description': b['description'],
#             'price': b['price'],
#             'offer_price': b['offer_price'],
#             'popular': b['popular'],
#             'stock': b['stock'],
#         }
#     )
#     status = 'Created' if created else 'Exists'
#     print(f'  {status}: {b["title"]}')

# print(f'\nDone! Total Products: {Product.objects.count()}, Categories: {Category.objects.count()}')
