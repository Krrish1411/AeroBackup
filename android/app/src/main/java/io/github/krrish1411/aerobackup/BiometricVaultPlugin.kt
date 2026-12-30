package io.github.krrish1411.aerobackup

import android.content.Context
import android.os.Build
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyPermanentlyInvalidatedException
import android.security.keystore.KeyProperties
import android.util.Base64
import androidx.biometric.BiometricManager
import androidx.biometric.BiometricPrompt
import androidx.core.content.ContextCompat
import androidx.fragment.app.FragmentActivity
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * Hardware-bound BIOMETRIC_STRONG KeyStore vault for encrypting/unlocking
 * the user's backup passphrase. Never stores plaintext on disk.
 */
@CapacitorPlugin(name = "BiometricVault")
class BiometricVaultPlugin : Plugin() {

    companion object {
        private const val ANDROID_KEYSTORE = "AndroidKeyStore"
        private const val KEY_ALIAS = "aerobackup_biometric_passphrase_v1"
        private const val PREFS_NAME = "aerobackup_biometric_vault"
        private const val PREF_CIPHERTEXT = "ct"
        private const val PREF_IV = "iv"
        private const val CIPHER_TRANSFORM = "AES/GCM/NoPadding"
    }

    @Volatile
    private var activePrompt: BiometricPrompt? = null

    override fun handleOnPause() {
        try {
            activePrompt?.cancelAuthentication()
        } catch (_: Exception) {
        }
        activePrompt = null
        super.handleOnPause()
    }

    private fun prefs() = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    private fun loadKeyStore(): KeyStore =
        KeyStore.getInstance(ANDROID_KEYSTORE).apply { load(null) }

    private fun deleteKeyAlias() {
        try {
            val ks = loadKeyStore()
            if (ks.containsAlias(KEY_ALIAS)) ks.deleteEntry(KEY_ALIAS)
        } catch (_: Exception) {
        }
    }

    private fun clearStoredBlob() {
        prefs().edit().remove(PREF_CIPHERTEXT).remove(PREF_IV).apply()
    }

    private fun getOrCreateSecretKey(): SecretKey {
        val ks = loadKeyStore()
        if (ks.containsAlias(KEY_ALIAS)) {
            (ks.getKey(KEY_ALIAS, null) as? SecretKey)?.let { return it }
        }
        val keyGen = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, ANDROID_KEYSTORE)
        val builder = KeyGenParameterSpec.Builder(
            KEY_ALIAS,
            KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
        )
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setUserAuthenticationRequired(true)

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            builder.setUserAuthenticationParameters(0, KeyProperties.AUTH_BIOMETRIC_STRONG)
        } else {
            @Suppress("DEPRECATION")
            builder.setInvalidatedByBiometricEnrollment(true)
        }
        keyGen.init(builder.build())
        return keyGen.generateKey()
    }

    private fun initEncryptCipher(retryOnInvalidated: Boolean = true): Cipher {
        return try {
            Cipher.getInstance(CIPHER_TRANSFORM).apply {
                init(Cipher.ENCRYPT_MODE, getOrCreateSecretKey())
            }
        } catch (e: KeyPermanentlyInvalidatedException) {
            if (!retryOnInvalidated) throw e
            deleteKeyAlias()
            clearStoredBlob()
            initEncryptCipher(retryOnInvalidated = false)
        }
    }

    private fun showBiometricPrompt(
        host: FragmentActivity,
        title: String,
        subtitle: String,
        cipher: Cipher,
        call: PluginCall,
        onAuthenticated: (Cipher) -> Unit
    ) {
        host.runOnUiThread {
            val executor = ContextCompat.getMainExecutor(host)
            val promptInfo = BiometricPrompt.PromptInfo.Builder()
                .setTitle(title)
                .setSubtitle(subtitle)
                .setNegativeButtonText("Cancel")
                .setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_STRONG)
                .build()

            val prompt = BiometricPrompt(
                host,
                executor,
                object : BiometricPrompt.AuthenticationCallback() {
                    override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) {
                        activePrompt = null
                        val authCipher = result.cryptoObject?.cipher
                        if (authCipher == null) {
                            call.reject("Fingerprint verification did not return a secure key.")
                            return
                        }
                        onAuthenticated(authCipher)
                    }

                    override fun onAuthenticationError(errorCode: Int, errString: CharSequence) {
                        activePrompt = null
                        if (errorCode == BiometricPrompt.ERROR_USER_CANCELED ||
                            errorCode == BiometricPrompt.ERROR_NEGATIVE_BUTTON ||
                            errorCode == BiometricPrompt.ERROR_CANCELED
                        ) {
                            call.reject("Cancelled")
                        } else {
                            call.reject(errString.toString())
                        }
                    }

                    override fun onAuthenticationFailed() {
                        // Allow user to retry fingerprint inside system prompt.
                    }
                }
            )
            activePrompt = prompt
            prompt.authenticate(promptInfo, BiometricPrompt.CryptoObject(cipher))
        }
    }

    @PluginMethod
    fun isAvailable(call: PluginCall) {
        val status = BiometricManager.from(context)
            .canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_STRONG)
        val res = JSObject().apply {
            put("available", status == BiometricManager.BIOMETRIC_SUCCESS)
            put("enrolled", status != BiometricManager.BIOMETRIC_ERROR_NONE_ENROLLED)
            put(
                "reason",
                when (status) {
                    BiometricManager.BIOMETRIC_SUCCESS -> "ready"
                    BiometricManager.BIOMETRIC_ERROR_NONE_ENROLLED -> "none_enrolled"
                    BiometricManager.BIOMETRIC_ERROR_NO_HARDWARE -> "no_hardware"
                    else -> "unavailable"
                }
            )
        }
        call.resolve(res)
    }

    @PluginMethod
    fun hasSavedPassphrase(call: PluginCall) {
        val sp = prefs()
        val hasBlob = !sp.getString(PREF_CIPHERTEXT, null).isNullOrEmpty() &&
            !sp.getString(PREF_IV, null).isNullOrEmpty()
        val hasKey = try {
            loadKeyStore().containsAlias(KEY_ALIAS)
        } catch (_: Exception) {
            false
        }
        call.resolve(JSObject().put("hasSaved", hasBlob && hasKey))
    }

    @PluginMethod
    fun savePassphrase(call: PluginCall) {
        val passphrase = call.getString("passphrase")
        if (passphrase.isNullOrEmpty()) {
            call.reject("Passphrase is required.")
            return
        }
        val host = activity as? FragmentActivity ?: run {
            call.reject("Biometric prompt requires an active screen.")
            return
        }
        try {
            val cipher = initEncryptCipher()
            showBiometricPrompt(
                host,
                "Save Backup Password",
                "Confirm your fingerprint to protect this password",
                cipher,
                call
            ) { authCipher ->
                try {
                    val ct = authCipher.doFinal(passphrase.toByteArray(Charsets.UTF_8))
                    val iv = authCipher.iv
                    prefs().edit()
                        .putString(PREF_CIPHERTEXT, Base64.encodeToString(ct, Base64.NO_WRAP))
                        .putString(PREF_IV, Base64.encodeToString(iv, Base64.NO_WRAP))
                        .apply()
                    call.resolve(JSObject().put("saved", true))
                } catch (err: Exception) {
                    call.reject("Failed to save password: ${err.message}")
                }
            }
        } catch (err: Exception) {
            call.reject("Biometric setup failed: ${err.message}")
        }
    }

    @PluginMethod
    fun unlockPassphrase(call: PluginCall) {
        val host = activity as? FragmentActivity ?: run {
            call.reject("Biometric prompt requires an active screen.")
            return
        }
        val sp = prefs()
        val ctB64 = sp.getString(PREF_CIPHERTEXT, null)
        val ivB64 = sp.getString(PREF_IV, null)
        if (ctB64.isNullOrEmpty() || ivB64.isNullOrEmpty()) {
            call.reject("No saved password found.")
            return
        }
        try {
            val iv = Base64.decode(ivB64, Base64.NO_WRAP)
            val ct = Base64.decode(ctB64, Base64.NO_WRAP)
            val cipher = Cipher.getInstance(CIPHER_TRANSFORM).apply {
                init(Cipher.DECRYPT_MODE, getOrCreateSecretKey(), GCMParameterSpec(128, iv))
            }
            showBiometricPrompt(
                host,
                "Unlock Backup Password",
                "Touch the sensor to unlock your saved backup password",
                cipher,
                call
            ) { authCipher ->
                try {
                    val plain = authCipher.doFinal(ct)
                    call.resolve(JSObject().put("passphrase", String(plain, Charsets.UTF_8)))
                } catch (err: Exception) {
                    call.reject("Could not decrypt saved password: ${err.message}")
                }
            }
        } catch (_: KeyPermanentlyInvalidatedException) {
            deleteKeyAlias()
            clearStoredBlob()
            call.reject("Biometrics changed on this device. Please type your backup password and save it again.")
        } catch (err: Exception) {
            call.reject("Biometric unlock failed: ${err.message}")
        }
    }

    @PluginMethod
    fun clearPassphrase(call: PluginCall) {
        deleteKeyAlias()
        clearStoredBlob()
        call.resolve(JSObject().put("cleared", true))
    }
}
