package com.dynamicappicon

import android.content.ComponentName
import android.content.pm.ActivityInfo
import android.content.pm.PackageManager
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.module.annotations.ReactModule

@ReactModule(name = DynamicAppIconModule.NAME)
class DynamicAppIconModule(private val reactContext: ReactApplicationContext) :
    NativeDynamicAppIconSpec(reactContext) {

    override fun getName(): String = NAME

    @ReactMethod
    override fun changeIcon(iconName: String, promise: Promise) {
        synchronized(LOCK) {
            try {
                val packageName = reactContext.packageName
                val pm = reactContext.packageManager

                val normalizedTarget = iconName.trim().lowercase()
                val isDefaultTarget = normalizedTarget == "default" || normalizedTarget.isEmpty()

                val managedAliases = getManagedAliasComponents(pm, packageName)

                if (managedAliases.isEmpty()) {
                    promise.reject(
                        "ICON_CHANGE_FAILED",
                        "No managed activity-alias components found in package manifest."
                    )
                    return
                }

                val targetAlias = managedAliases.find { alias ->
                    if (isDefaultTarget) {
                        alias.canonicalName.equals("default", ignoreCase = true) ||
                            alias.component.className.endsWith(".MainActivityDefault", ignoreCase = true)
                    } else {
                        alias.canonicalName.equals(normalizedTarget, ignoreCase = true) ||
                            alias.component.className.endsWith("MainActivity$normalizedTarget", ignoreCase = true) ||
                            alias.component.className.endsWith("MainActivity_$normalizedTarget", ignoreCase = true)
                    }
                }

                if (targetAlias == null) {
                    promise.reject(
                        "ICON_NOT_FOUND",
                        "Activity alias for icon '$iconName' was not found in AndroidManifest.xml"
                    )
                    return
                }

                // Short-circuit if target is already the sole enabled managed alias
                val alreadyOnlyActive = managedAliases.all { alias ->
                    val enabled = isComponentEffectivelyEnabled(pm, alias.component, alias.activityInfo)
                    if (alias.component == targetAlias.component) enabled else !enabled
                }
                if (alreadyOnlyActive) {
                    promise.resolve(true)
                    return
                }

                // Record previous states for rollback on partial failure
                val previousStates = managedAliases.associate { alias ->
                    alias.component to pm.getComponentEnabledSetting(alias.component)
                }

                val modified = mutableListOf<ComponentName>()
                try {
                    // Enable the target launcher entry first so there is never zero launcher entries
                    pm.setComponentEnabledSetting(
                        targetAlias.component,
                        PackageManager.COMPONENT_ENABLED_STATE_ENABLED,
                        PackageManager.DONT_KILL_APP
                    )
                    modified.add(targetAlias.component)

                    for (alias in managedAliases) {
                        if (alias.component != targetAlias.component) {
                            pm.setComponentEnabledSetting(
                                alias.component,
                                PackageManager.COMPONENT_ENABLED_STATE_DISABLED,
                                PackageManager.DONT_KILL_APP
                            )
                            modified.add(alias.component)
                        }
                    }
                } catch (inner: Exception) {
                    // Rollback any modified components in reverse order
                    for (component in modified.asReversed()) {
                        val prevState = previousStates[component] ?: continue
                        try {
                            pm.setComponentEnabledSetting(
                                component,
                                prevState,
                                PackageManager.DONT_KILL_APP
                            )
                        } catch (_: Exception) {
                            // Best-effort rollback
                        }
                    }
                    throw inner
                }

                promise.resolve(true)
            } catch (e: Exception) {
                promise.reject("ICON_CHANGE_FAILED", e.message, e)
            }
        }
    }

    @ReactMethod
    override fun restoreDefaultIcon(promise: Promise) {
        changeIcon("Default", promise)
    }

    @ReactMethod
    override fun getCurrentIcon(promise: Promise) {
        synchronized(LOCK) {
            try {
                val pm = reactContext.packageManager
                val packageName = reactContext.packageName
                val managedAliases = getManagedAliasComponents(pm, packageName)

                for (alias in managedAliases) {
                    if (isComponentEffectivelyEnabled(pm, alias.component, alias.activityInfo)) {
                        val name = alias.canonicalName
                        if (name.isNotEmpty() && !name.equals("default", ignoreCase = true)) {
                            promise.resolve(name)
                            return
                        }
                    }
                }

                promise.resolve("Default")
            } catch (e: Exception) {
                promise.reject("GET_ICON_FAILED", e.message, e)
            }
        }
    }

    @ReactMethod
    override fun showSplash(configStr: String, promise: Promise) {
        promise.resolve(null)
    }

    @ReactMethod
    override fun hideSplash(promise: Promise) {
        promise.resolve(null)
    }

    private data class ManagedAlias(
        val component: ComponentName,
        val activityInfo: ActivityInfo,
        val canonicalName: String
    )

    private fun getManagedAliasComponents(
        pm: PackageManager,
        packageName: String
    ): List<ManagedAlias> {
        val flags = PackageManager.GET_ACTIVITIES or
            PackageManager.GET_DISABLED_COMPONENTS or
            PackageManager.GET_META_DATA

        val packageInfo = if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.TIRAMISU) {
            pm.getPackageInfo(
                packageName,
                PackageManager.PackageInfoFlags.of(flags.toLong())
            )
        } else {
            @Suppress("DEPRECATION")
            pm.getPackageInfo(packageName, flags)
        }

        val activities = packageInfo.activities ?: return emptyList()
        return activities.mapNotNull { activityInfo ->
            // CRITICAL SAFETY GUARD: Only <activity-alias> entries have targetActivity != null.
            // Real <activity> components (e.g. MainActivity, MainActivitySettings) must NEVER be modified.
            if (activityInfo.targetActivity == null) {
                return@mapNotNull null
            }

            val metaIconName = activityInfo.metaData?.getString(META_ICON_NAME)
            val className = activityInfo.name

            val canonicalName = when {
                !metaIconName.isNullOrBlank() -> metaIconName.trim()
                className.endsWith(".MainActivityDefault", ignoreCase = true) -> "Default"
                className.contains("MainActivity") &&
                    className != "$packageName.MainActivity" &&
                    !className.endsWith(".MainActivity") -> {
                    className.substringAfterLast("MainActivity", "").trimStart('_')
                }
                else -> return@mapNotNull null
            }

            if (canonicalName.isEmpty()) {
                return@mapNotNull null
            }

            ManagedAlias(
                component = ComponentName(packageName, className),
                activityInfo = activityInfo,
                canonicalName = canonicalName
            )
        }
    }

    private fun isComponentEffectivelyEnabled(
        pm: PackageManager,
        component: ComponentName,
        activityInfo: ActivityInfo
    ): Boolean {
        return when (pm.getComponentEnabledSetting(component)) {
            PackageManager.COMPONENT_ENABLED_STATE_ENABLED -> true
            PackageManager.COMPONENT_ENABLED_STATE_DISABLED,
            PackageManager.COMPONENT_ENABLED_STATE_DISABLED_USER,
            PackageManager.COMPONENT_ENABLED_STATE_DISABLED_UNTIL_USED -> false
            else -> activityInfo.enabled
        }
    }

    companion object {
        const val NAME = "DynamicAppIcon"
        const val META_ICON_NAME = "com.dynamicappicon.ICON_NAME"
        private val LOCK = Any()
    }
}
