#!/usr/bin/env python3
"""
Test script to verify FAQ link removal from header
"""
import subprocess
import os
from bs4 import BeautifulSoup

def test_header_fix():
    """Test that FAQ link is removed from header but remains in sidebar"""

    # Read the built donate page
    donate_path = os.path.join("dist", "donate.html")
    with open(donate_path, 'r', encoding='utf-8') as f:
        content = f.read()

    soup = BeautifulSoup(content, 'html.parser')

    # Find header section
    header = soup.find('header')
    if not header:
        print("❌ Header not found")
        return False

    # Find header navigation div
    header_nav = header.find('div', class_='flex', attrs={'style': 'gap: 0.5rem;'})
    if not header_nav:
        # Try alternative selector
        header_nav = header.find('div', {'class': lambda x: x and 'flex items-center gap-2' in x})

    if not header_nav:
        print("❌ Header navigation div not found")
        return False

    # Check that FAQ link is NOT in header
    faq_in_header = header_nav.find('a', href='/faq/', string='FAQ')
    if faq_in_header:
        print("❌ FAQ link still present in header")
        return False

    # Check that dark mode button is still there
    dark_mode_btn = header_nav.find('button', {'data-dark-mode-toggle': True})
    if not dark_mode_btn:
        print("❌ Dark mode button not found in header")
        return False

    # Check that FAQ link IS in sidebar
    sidebar = soup.find('nav', {'class': 'sidebar-nav'})
    if not sidebar:
        print("❌ Sidebar not found")
        return False

    faq_in_sidebar = sidebar.find('a', href='/faq/', string='FAQ')
    if not faq_in_sidebar:
        print("❌ FAQ link not found in sidebar")
        return False

    print("✅ All tests passed!")
    print("- FAQ link removed from header")
    print("- Dark mode button remains in header")
    print("- FAQ link preserved in sidebar")

    return True

if __name__ == "__main__":
    result = test_header_fix()
    exit(0 if result else 1)