// Material Design 3 PasswordMonkey Script

function init() {
    // --- DOM Elements ---
    const lengthSlider = document.getElementById('password-length');
    const lengthValue = document.getElementById('length-value');
    const uppercaseCheckbox = document.getElementById('uppercase');
    const lowercaseCheckbox = document.getElementById('lowercase');
    const numbersCheckbox = document.getElementById('numbers');
    const symbolsCheckbox = document.getElementById('symbols');
    const excludeAmbiguousCheckbox = document.getElementById('exclude-ambiguous');
    const excludeSimilarCheckbox = document.getElementById('exclude-similar');
    const generateBtn = document.getElementById('generate-btn');
    const generatedPasswordDiv = document.getElementById('generated-password');
    const passwordContainer = document.getElementById('password-container');
    const passwordGenerator = document.getElementById('password-generator');
    const copyBtn = document.getElementById('copy-btn');
    const tooltip = document.getElementById('tooltip');
    const quickCopyBtn = document.getElementById('quick-copy-btn');
    const quickCopyIcon = quickCopyBtn ? quickCopyBtn.querySelector('.material-symbols-outlined') : null;
    let quickCopyTimer = null;
    const darkModeToggles = Array.from(document.querySelectorAll('[data-dark-mode-toggle]'));
    const darkModeIcons = Array.from(document.querySelectorAll('[data-dark-mode-icon]'));
    const installPwaButtons = Array.from(document.querySelectorAll('[data-install-pwa-btn]'));
    const strengthText = document.getElementById('strength-text');
    const qrCodeBtn = document.getElementById('qr-code-btn');
    const qrCodeModal = document.getElementById('qr-code-modal');
    const closeQrModalBtn = document.getElementById('close-qr-modal-btn');
    const qrCodeContainer = document.getElementById('qr-code-container');
    const toggleVisibilityBtn = document.getElementById('toggle-visibility-btn');
    const showPasswordBtn = document.getElementById('show-password-btn');
    let passwordHidden = false;
    let deferredPrompt;

    function setPasswordHidden(hidden) {
        passwordHidden = hidden;
        if (generatedPasswordDiv) {
            if (hidden) {
                generatedPasswordDiv.classList.add('password-hidden');
            } else {
                generatedPasswordDiv.classList.remove('password-hidden');
            }
        }
        if (toggleVisibilityBtn) {
            toggleVisibilityBtn.setAttribute('aria-pressed', hidden ? 'true' : 'false');
            const icon = toggleVisibilityBtn.querySelector('.material-symbols-outlined');
            if (icon) {
                icon.textContent = hidden ? 'visibility_off' : 'visibility';
            }
        }
        if (showPasswordBtn) {
            if (hidden) {
                showPasswordBtn.classList.remove('hidden');
                showPasswordBtn.classList.add('flex');
            } else {
                showPasswordBtn.classList.add('hidden');
                showPasswordBtn.classList.remove('flex');
            }
        }
        try {
            localStorage.setItem('pm_hide_password', hidden ? '1' : '0');
        } catch (e) {
            // Ignore localStorage errors (e.g. if disabled)
        }
    }

    // --- QR Code Modal ---
    if (qrCodeBtn) {
        qrCodeBtn.addEventListener('click', () => {
            const password = generatedPasswordDiv.textContent;
            
            if (password === 'Click Generate' || password === 'Select options') {
                alert('Please generate a password first.');
                return;
            }

            // Check if QRCode.js library is available
            if (typeof QRCode === 'undefined') {
                console.error('QRCode.js library not loaded. Please include it in your HTML.');
                alert('QR Code functionality is currently unavailable. Please try again later.');
                return;
            }
            
            // Clear previous QR code
            qrCodeContainer.innerHTML = '';
            
            // Generate new QR code using qrcode.js
            try {
                new QRCode(qrCodeContainer, {
                    text: password,
                    width: 200,
                    height: 200,
                    colorDark: '#0f172a',
                    colorLight: '#ffffff',
                    correctLevel: QRCode.CorrectLevel.H
                });
            } catch (error) {
                console.error('QR Code generation failed:', error);
                qrCodeContainer.innerHTML = '<p class="text-red-500">Failed to generate QR code</p>';
            }
            
            qrCodeModal.classList.remove('hidden');
        });
    }
    
    if (closeQrModalBtn) {
        closeQrModalBtn.addEventListener('click', () => {
            qrCodeModal.classList.add('hidden');
        });
    }
    
    // Close QR modal on backdrop click or Escape
    window.addEventListener('click', (event) => {
        if (event.target === qrCodeModal) {
            qrCodeModal.classList.add('hidden');
        }
    });
    window.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && qrCodeModal && !qrCodeModal.classList.contains('hidden')) {
            qrCodeModal.classList.add('hidden');
            if (qrCodeBtn) qrCodeBtn.focus();
        }
    });

    // --- PWA Installation ---
    if (installPwaButtons.length > 0) {
        window.addEventListener('beforeinstallprompt', (e) => {
            e.preventDefault();
            deferredPrompt = e;
            installPwaButtons.forEach((button) => button.classList.remove('hidden'));
        });

        installPwaButtons.forEach((button) => {
            button.addEventListener('click', async () => {
                if (!deferredPrompt) return;
                deferredPrompt.prompt();
                const { outcome } = await deferredPrompt.userChoice;
                if (outcome === 'accepted') {
                    installPwaButtons.forEach((installButton) => installButton.classList.add('hidden'));
                }
                deferredPrompt = null;
            });
        });
    }

    // --- Service Worker Registration ---
    if ('serviceWorker' in navigator) {
        navigator.serviceWorker.register('/service-worker.js');
    }

    // --- Character Sets ---
    const uppercaseChars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    const lowercaseChars = 'abcdefghijklmnopqrstuvwxyz';
    const numberChars = '0123456789';
    const symbolChars = '!@#$%^&*()_+-=[]{}|;:,.<>?';
    const ambiguousChars = 'iIlL1!|oO0';
    const similarChars = '0Oo1lI';

    // --- Functions ---

    function generatePassword() {
        let length = parseInt(lengthSlider.value);
        let charset = '';
        if (uppercaseCheckbox.checked) charset += uppercaseChars;
        if (lowercaseCheckbox.checked) charset += lowercaseChars;
        if (numbersCheckbox.checked) charset += numberChars;
        if (symbolsCheckbox.checked) charset += symbolChars;
        if (charset === '') {
            charset = uppercaseChars + lowercaseChars + numberChars + symbolChars;
            [uppercaseCheckbox, lowercaseCheckbox, numbersCheckbox, symbolsCheckbox].forEach(cb => cb.checked = true);
        }
        if (excludeAmbiguousCheckbox.checked) {
            charset = charset.split('').filter(char => !ambiguousChars.includes(char)).join('');
        }
        if (excludeSimilarCheckbox.checked) {
            charset = charset.split('').filter(char => !similarChars.includes(char)).join('');
        }
        let password = '';
        if (charset.length > 0) {
            const charsetLen = charset.length;
            const range = 0x100000000; // 2^32
            const threshold = range - (range % charsetLen); // reject values >= threshold
            const randomValues = new Uint32Array(length);
            window.crypto.getRandomValues(randomValues);
            const redraw = new Uint32Array(1);
            for (let i = 0; i < length; i++) {
                let val = randomValues[i];
                while (val >= threshold) {
                    window.crypto.getRandomValues(redraw);
                    val = redraw[0];
                }
                password += charset[val % charsetLen];
            }
        }
        return password;
    }

    function calculateStrength(password) {
        if (password === 'Click Generate' || password === 'Select options') return 0;
        if (!password) return 0;
        
        // Calculate entropy based on character set size and length
        let charsetSize = 0;
        if (/[a-z]/.test(password)) charsetSize += 26;
        if (/[A-Z]/.test(password)) charsetSize += 26;
        if (/[0-9]/.test(password)) charsetSize += 10;
        if (/[^A-Za-z0-9]/.test(password)) charsetSize += 32; // Approximate symbol count
        
        // Entropy = log2(charsetSize^length) = length * log2(charsetSize)
        const entropy = password.length * Math.log2(charsetSize);
        
        return entropy;
    }

    function updateStrengthDisplay(password) {
        if (!passwordContainer) return;
        
        const entropy = calculateStrength(password);
        
        // Clear all classes first
        passwordGenerator.classList.remove('strength-weak', 'strength-fair', 'strength-good', 'strength-strong');
        passwordContainer.classList.remove('strength-weak', 'strength-fair', 'strength-good', 'strength-strong');
        strengthText.classList.remove('strength-weak', 'strength-fair', 'strength-good', 'strength-strong');
        strengthText.textContent = '';
        strengthText.style.display = 'none';

        if (entropy === 0) {
            // No password - default state
        } else if (entropy < 32) {
            // Weak: Less than 32 bits of entropy
            passwordGenerator.classList.add('strength-weak');
            passwordContainer.classList.add('strength-weak');
            strengthText.textContent = `${Math.round(entropy)}-bit • Weak`;
            strengthText.classList.add('strength-weak');
            strengthText.style.display = 'inline';
        } else if (entropy < 64) {
            // Fair: 32-64 bits of entropy
            passwordGenerator.classList.add('strength-fair');
            passwordContainer.classList.add('strength-fair');
            strengthText.textContent = `${Math.round(entropy)}-bit • Fair`;
            strengthText.classList.add('strength-fair');
            strengthText.style.display = 'inline';
        } else if (entropy < 128) {
            // Good: 64-128 bits of entropy
            passwordGenerator.classList.add('strength-good');
            passwordContainer.classList.add('strength-good');
            strengthText.textContent = `${Math.round(entropy)}-bit • Good`;
            strengthText.classList.add('strength-good');
            strengthText.style.display = 'inline';
        } else {
            // Strong: 128+ bits of entropy
            passwordGenerator.classList.add('strength-strong');
            passwordContainer.classList.add('strength-strong');
            strengthText.textContent = `${Math.round(entropy)}-bit • Strong`;
            strengthText.classList.add('strength-strong');
            strengthText.style.display = 'inline';
        }
    }

    function renderColorCodedPassword(text) {
        generatedPasswordDiv.innerHTML = '';
        for (const char of text) {
            const span = document.createElement('span');
            span.textContent = char;
            if (/[0-9]/.test(char)) {
                span.style.color = '#fcd34d'; // amber-300 digits
            } else if (!/[A-Za-z0-9]/.test(char)) {
                span.style.color = '#f472b6'; // pink-400 symbols
            } else if (/[A-Z]/.test(char)) {
                span.style.color = '#34d399'; // emerald-400 uppercase
            } else {
                span.style.color = '#7dd3fc'; // sky-300 lowercase
            }
            generatedPasswordDiv.appendChild(span);
        }
    }

    function handleParameterChange() {
        const password = generatePassword();
        renderColorCodedPassword(password || 'Select options');
        updateStrengthDisplay(password);
    }

    function setDarkMode(enabled) {
        const isDark = enabled;
        if (isDark) {
            document.documentElement.classList.add('dark');
        } else {
            document.documentElement.classList.remove('dark');
        }
        try {
            localStorage.setItem('pm_dark', isDark ? '1' : '0');
        } catch (e) {
            // Ignore localStorage errors (e.g. if disabled)
        }

        darkModeIcons.forEach((icon) => {
            icon.textContent = isDark ? 'light_mode' : 'dark_mode';
        });
        
        if (typeof updateStrengthDisplay === 'function' && generatedPasswordDiv) {
            updateStrengthDisplay(generatedPasswordDiv.textContent);
        }

        // If QR modal is open, regenerate QR code with new colors
        if (qrCodeModal && !qrCodeModal.classList.contains('hidden')) {
            const password = generatedPasswordDiv.textContent;
            if (password && password !== 'Click Generate' && password !== 'Select options') {
                qrCodeContainer.innerHTML = '';
                try {
                    new QRCode(qrCodeContainer, {
                        text: password,
                        width: 200,
                        height: 200,
                        colorDark: '#0f172a',
                        colorLight: '#ffffff',
                        correctLevel: QRCode.CorrectLevel.H
                    });
                } catch (error) {
                    console.error('QR Code regeneration failed:', error);
                    qrCodeContainer.innerHTML = '<p class="text-red-500">Failed to regenerate QR code</p>';
                }
            }
        }
    }
    
    // --- Event Listeners ---
    
    const allCheckboxes = [uppercaseCheckbox, lowercaseCheckbox, numbersCheckbox, symbolsCheckbox, excludeAmbiguousCheckbox, excludeSimilarCheckbox];
    allCheckboxes.forEach(el => {
        if (el) el.addEventListener('change', handleParameterChange);
    });

    if (lengthSlider) {
        lengthSlider.addEventListener('input', () => {
            lengthValue.textContent = lengthSlider.value;
            handleParameterChange();
        });
    }
    
    if (generateBtn) {
        generateBtn.addEventListener('click', handleParameterChange);
    }

    if (toggleVisibilityBtn) {
        toggleVisibilityBtn.addEventListener('click', () => {
            setPasswordHidden(!passwordHidden);
        });
    }

    if (showPasswordBtn) {
        showPasswordBtn.addEventListener('click', () => {
            setPasswordHidden(false);
        });
    }

    if (copyBtn) {
        copyBtn.addEventListener('click', () => {
            const passText = generatedPasswordDiv.textContent;
            if (passText && passText !== 'Click Generate' && passText !== 'Select options') {
                navigator.clipboard.writeText(passText).then(() => {
                    tooltip.classList.add('tooltip-visible');
                    setTimeout(() => tooltip.classList.remove('tooltip-visible'), 2000);
                });
            }
        });
    }

    // --- Quick Copy Icon Button (top app bar) ---
    if (quickCopyBtn) {
        quickCopyBtn.addEventListener('click', () => {
            const passText = generatedPasswordDiv.textContent;
            if (!passText || passText === 'Click Generate' || passText === 'Select options') {
                return;
            }
            navigator.clipboard.writeText(passText).then(() => {
                if (quickCopyIcon) {
                    quickCopyIcon.textContent = 'check';
                    quickCopyIcon.classList.add('text-emerald-500');
                }
                if (quickCopyTimer) {
                    clearTimeout(quickCopyTimer);
                }
                quickCopyTimer = setTimeout(() => {
                    if (quickCopyIcon) {
                        quickCopyIcon.textContent = 'content_copy';
                        quickCopyIcon.classList.remove('text-emerald-500');
                    }
                    quickCopyTimer = null;
                }, 1500);
            });
        });
    }

    darkModeToggles.forEach((toggle) => {
        toggle.addEventListener('click', () => {
            setDarkMode(!document.documentElement.classList.contains('dark'));
        });
    });

    // --- Initial State Sync ---
    // The inline script in index.html handles the class. Here we sync the icon.
    const isInitiallyDark = document.documentElement.classList.contains('dark');
    darkModeIcons.forEach((icon) => {
        icon.textContent = isInitiallyDark ? 'light_mode' : 'dark_mode';
    });

    // Restore persisted hide/show preference (mirrors the pm_dark pattern)
    if (toggleVisibilityBtn) {
        try {
            if (localStorage.getItem('pm_hide_password') === '1') {
                setPasswordHidden(true);
            }
        } catch (e) {
            // Ignore localStorage errors (e.g. if disabled)
        }
    }

    if (document.getElementById('generate-btn')) {
        handleParameterChange();
    }

    // Expose API for WebMCP tools
    window.passwordGeneratorAPI = {
        generate: function(options = {}) {
            // Temporarily override settings if provided
            const originalLength = lengthSlider.value;
            const originalUppercase = uppercaseCheckbox.checked;
            const originalLowercase = lowercaseCheckbox.checked;
            const originalNumbers = numbersCheckbox.checked;
            const originalSymbols = symbolsCheckbox.checked;
            const originalExcludeAmbiguous = excludeAmbiguousCheckbox.checked;
            const originalExcludeSimilar = excludeSimilarCheckbox.checked;

            if (options.length !== undefined) {
                lengthSlider.value = options.length;
                lengthValue.textContent = options.length;
            }
            if (options.includeUppercase !== undefined) {
                uppercaseCheckbox.checked = options.includeUppercase;
            }
            if (options.includeLowercase !== undefined) {
                lowercaseCheckbox.checked = options.includeLowercase;
            }
            if (options.includeNumbers !== undefined) {
                numbersCheckbox.checked = options.includeNumbers;
            }
            if (options.includeSymbols !== undefined) {
                symbolsCheckbox.checked = options.includeSymbols;
            }
            if (options.excludeAmbiguous !== undefined) {
                excludeAmbiguousCheckbox.checked = options.excludeAmbiguous;
            }
            if (options.excludeSimilar !== undefined) {
                excludeSimilarCheckbox.checked = options.excludeSimilar;
            }

            const password = generatePassword();
            renderColorCodedPassword(password || 'Select options');
            updateStrengthDisplay(password);

            // Restore original settings
            lengthSlider.value = originalLength;
            lengthValue.textContent = originalLength;
            uppercaseCheckbox.checked = originalUppercase;
            lowercaseCheckbox.checked = originalLowercase;
            numbersCheckbox.checked = originalNumbers;
            symbolsCheckbox.checked = originalSymbols;
            excludeAmbiguousCheckbox.checked = originalExcludeAmbiguous;
            excludeSimilarCheckbox.checked = originalExcludeSimilar;

            return JSON.stringify({
                password: password,
                strength: calculateStrength(password),
                length: password.length,
                options: {
                    length: password.length,
                    includeUppercase: /[A-Z]/.test(password),
                    includeLowercase: /[a-z]/.test(password),
                    includeNumbers: /[0-9]/.test(password),
                    includeSymbols: /[^A-Za-z0-9]/.test(password)
                }
            });
        },

        copy: function() {
            const passText = generatedPasswordDiv.textContent;
            if (passText && passText !== 'Click Generate' && passText !== 'Select options') {
                navigator.clipboard.writeText(passText).then(() => {
                    if (tooltip) {
                        tooltip.classList.add('tooltip-visible');
                        setTimeout(() => tooltip.classList.remove('tooltip-visible'), 2000);
                    }
                });
                return JSON.stringify({ success: true, message: 'Password copied to clipboard' });
            }
            return JSON.stringify({ success: false, message: 'No password to copy' });
        },

        calculateStrength: function(password) {
            const entropy = calculateStrength(password);
            let strength = 'Weak';
            if (entropy >= 128) strength = 'Strong';
            else if (entropy >= 64) strength = 'Good';
            else if (entropy >= 32) strength = 'Fair';

            return JSON.stringify({
                password: password,
                entropy: entropy,
                strength: strength,
                length: password.length,
                recommendations: generateRecommendations(password, entropy)
            });
        },

        generateQR: async function(password) {
            return new Promise((resolve) => {
                if (typeof QRCode === 'undefined') {
                    resolve(JSON.stringify({ success: false, message: 'QR Code library not available' }));
                    return;
                }

                const tempDiv = document.createElement('div');
                document.body.appendChild(tempDiv);

                try {
                    new QRCode(tempDiv, {
                        text: password,
                        width: 200,
                        height: 200,
                        colorDark: '#000000',
                        colorLight: '#ffffff',
                        correctLevel: QRCode.CorrectLevel.H
                    });

                    const qrDataURL = tempDiv.querySelector('canvas').toDataURL();
                    document.body.removeChild(tempDiv);

                    resolve(JSON.stringify({
                        success: true,
                        qrDataURL: qrDataURL,
                        message: 'QR code generated successfully'
                    }));
                } catch (error) {
                    document.body.removeChild(tempDiv);
                    resolve(JSON.stringify({ success: false, message: error.message }));
                }
            });
        },

        validateOptions: function(input) {
            const { length, options } = input;
            const warnings = [];
            const recommendations = [];

            if (length < 12) {
                warnings.push('Password length is less than 12 characters, which may not be secure enough.');
                recommendations.push('Use at least 12 characters for better security.');
            }

            if (length > 50) {
                warnings.push('Password length exceeds 50 characters, which may be unnecessarily long.');
            }

            if (options) {
                const enabledTypes = [
                    options.uppercase,
                    options.lowercase,
                    options.numbers,
                    options.symbols
                ].filter(Boolean).length;

                if (enabledTypes < 3) {
                    warnings.push('Less than 3 character types enabled.');
                    recommendations.push('Enable at least 3 character types for stronger passwords.');
                }

                if (enabledTypes === 0) {
                    warnings.push('No character types enabled!');
                    recommendations.push('At least one character type must be enabled.');
                }
            }

            return JSON.stringify({
                valid: warnings.length === 0,
                warnings: warnings,
                recommendations: recommendations,
                assessedAt: new Date().toISOString()
            });
        }
    };

    // Helper function for strength recommendations
    function generateRecommendations(password, entropy) {
        const recommendations = [];

        if (entropy < 32) {
            recommendations.push('Password is weak. Increase length and character variety.');
        }
        if (password.length < 12) {
            recommendations.push('Use at least 12 characters.');
        }
        if (!/[A-Z]/.test(password)) {
            recommendations.push('Add uppercase letters.');
        }
        if (!/[a-z]/.test(password)) {
            recommendations.push('Add lowercase letters.');
        }
        if (!/[0-9]/.test(password)) {
            recommendations.push('Add numbers.');
        }
        if (!/[^A-Za-z0-9]/.test(password)) {
            recommendations.push('Add special characters.');
        }

        if (recommendations.length === 0) {
            recommendations.push('Password meets security best practices.');
        }

        return recommendations;
    }

    // JSON-LD structured data
  const orgJsonLd = {
    "@context": "https://schema.org",
    "@type": "Organization",
    "name": "PasswordMonkey",
    "url": "https://passwordmonkey.org/",
    "logo": "https://passwordmonkey.org/favicon_io/android-chrome-192x192.png",
    "sameAs": [
      "https://twitter.com/yourhandle",
      "https://facebook.com/yourpage"
    ]
  };
  const jsonLdContainer = document.getElementById('jsonld-organization');
  if (jsonLdContainer) jsonLdContainer.textContent = JSON.stringify(orgJsonLd, null, 2);
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
} else {
    init();
}