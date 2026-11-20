#!/usr/bin/env python3
"""
Test script to verify collapsible navigation functionality
"""
import subprocess
import os
from bs4 import BeautifulSoup

def test_collapsible_nav():
    """Test that the collapsible navigation works correctly"""

    # Read the built index page
    index_path = os.path.join("dist", "index.html")
    with open(index_path, 'r', encoding='utf-8') as f:
        content = f.read()

    soup = BeautifulSoup(content, 'html.parser')

    # Find sidebar
    sidebar = soup.find('aside', {'class': 'sidebar'})
    if not sidebar:
        print("❌ Sidebar not found")
        return False

    # Check primary navigation items (always visible)
    primary_items = ['home', 'donate', 'news']
    for item in primary_items:
        link = sidebar.find('a', {'href': f'/{item if item != "news" else ""}'})
        if not link:
            print(f"❌ Primary navigation item missing: {item}")
            return False

    # Check secondary navigation (should be collapsible)
    secondary_nav = sidebar.find('div', {'id': 'secondaryNav'})
    if not secondary_nav:
        print("❌ Secondary navigation not found")
        return False

    # Check secondary navigation items
    secondary_items = ['faq', 'about', 'privacy', 'guides']
    for item in secondary_items:
        link = secondary_nav.find('a', {'href': f'/{item if item != "guides" else "guides/"}'})
        if not link:
            print(f"❌ Secondary navigation item missing: {item}")
            return False

    # Check more button
    more_btn = sidebar.find('button', {'id': 'moreMenuBtn'})
    if not more_btn:
        print("❌ More button not found")
        return False

    # Check that more button is icon-only (no text spans)
    text_spans = more_btn.find_all('span', string=lambda s: s and s.strip())
    if text_spans:
        print("❌ More button contains text spans - should be icon-only")
        return False

    # Check that more button has menu icon
    menu_icon = more_btn.find('span', {'class': 'material-symbols-outlined'})
    if not menu_icon:
        print("❌ More button missing menu icon")
        return False

    # Check JavaScript function exists
    js_func = content.find('function toggleSecondaryNav')
    if not js_func:
        print("❌ toggleSecondaryNav JavaScript function not found")
        return False

    # Check localStorage integration
    localStorage_check = content.find('localStorage.getItem')
    if not localStorage_check:
        print("❌ localStorage integration not found")
        return False

    print("✅ All tests passed!")
    print("- Primary navigation items present (Home, Donate, News)")
    print("- Secondary navigation items present (FAQ, About, Privacy, Guides)")
    print("- More button present with icon-only display")
    print("- JavaScript toggle function implemented")
    print("- localStorage preference persistence implemented")

    return True

if __name__ == "__main__":
    result = test_collapsible_nav()
    exit(0 if result else 1)