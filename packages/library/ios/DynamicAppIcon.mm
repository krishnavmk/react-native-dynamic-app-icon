#import "DynamicAppIcon.h"
#import <React/RCTLog.h>

@implementation DynamicAppIcon

RCT_EXPORT_MODULE(DynamicAppIcon)

static NSUInteger sCurrentRequestToken = 0;

/**
 * setAlternateIconName: on the iOS Simulator sporadically returns
 * "Resource temporarily unavailable" (EAGAIN / error code 11).
 * Retry with a short delay up to kMaxAttempts, unless superseded by a newer request.
 */
+ (void)setIconName:(NSString * _Nullable)iconName
              token:(NSUInteger)token
            attempt:(int)attempt
           resolver:(RCTPromiseResolveBlock)resolve
           rejecter:(RCTPromiseRejectBlock)reject
{
    static const int kMaxAttempts = 5;
    static const double kRetryDelaySeconds = 0.35;

    if (token != sCurrentRequestToken) {
        reject(@"ICON_CHANGE_SUPERSEDED", @"Icon change was superseded by a newer request.", nil);
        return;
    }

    [UIApplication.sharedApplication setAlternateIconName:iconName completionHandler:^(NSError *error) {
        if (token != sCurrentRequestToken) {
            reject(@"ICON_CHANGE_SUPERSEDED", @"Icon change was superseded by a newer request.", nil);
            return;
        }

        if (!error) {
            resolve(@(YES));
            return;
        }

        // EAGAIN = 11 — "Resource temporarily unavailable", simulator-only transient error
        BOOL isTransient = ([error.domain isEqualToString:NSPOSIXErrorDomain] && error.code == 11)
                         || [error.localizedDescription containsString:@"Resource temporarily unavailable"];

        if (isTransient && attempt < kMaxAttempts) {
            dispatch_after(
                dispatch_time(DISPATCH_TIME_NOW, (int64_t)(kRetryDelaySeconds * NSEC_PER_SEC)),
                dispatch_get_main_queue(),
                ^{
                    RCTLogInfo(@"[DynamicAppIcon] Retrying setAlternateIconName (attempt %d/%d)", attempt + 1, kMaxAttempts);
                    [DynamicAppIcon setIconName:iconName
                                          token:token
                                        attempt:attempt + 1
                                       resolver:resolve
                                       rejecter:reject];
                }
            );
        } else {
            reject(@"ICON_CHANGE_FAILED", error.localizedDescription, error);
        }
    }];
}

+ (void)applyIconName:(NSString *)iconName
             resolver:(RCTPromiseResolveBlock)resolve
             rejecter:(RCTPromiseRejectBlock)reject
{
    dispatch_async(dispatch_get_main_queue(), ^{
        if (![UIApplication.sharedApplication supportsAlternateIcons]) {
            reject(@"UNSUPPORTED", @"Alternate icons are not supported on this device.", nil);
            return;
        }

        NSString *currentIcon = UIApplication.sharedApplication.alternateIconName;
        NSString *trimmedName = [iconName stringByTrimmingCharactersInSet:[NSCharacterSet whitespaceAndNewlineCharacterSet]];
        BOOL isDefaultTarget = (trimmedName == nil ||
                                [trimmedName length] == 0 ||
                                [trimmedName.lowercaseString isEqualToString:@"default"]);

        // Already on the requested icon — resolve immediately
        if ((currentIcon == nil && isDefaultTarget) ||
            (currentIcon != nil && [currentIcon isEqualToString:trimmedName])) {
            resolve(@(YES));
            return;
        }

        sCurrentRequestToken += 1;
        NSUInteger token = sCurrentRequestToken;
        NSString *targetIcon = isDefaultTarget ? nil : trimmedName;
        [DynamicAppIcon setIconName:targetIcon token:token attempt:1 resolver:resolve rejecter:reject];
    });
}

RCT_EXPORT_METHOD(changeIcon:(NSString *)iconName
                  resolve:(RCTPromiseResolveBlock)resolve
                  reject:(RCTPromiseRejectBlock)reject)
{
    [DynamicAppIcon applyIconName:iconName resolver:resolve rejecter:reject];
}

RCT_EXPORT_METHOD(restoreDefaultIcon:(RCTPromiseResolveBlock)resolve
                  reject:(RCTPromiseRejectBlock)reject)
{
    [DynamicAppIcon applyIconName:@"Default" resolver:resolve rejecter:reject];
}

RCT_EXPORT_METHOD(getCurrentIcon:(RCTPromiseResolveBlock)resolve
                  reject:(RCTPromiseRejectBlock)reject)
{
    dispatch_async(dispatch_get_main_queue(), ^{
        NSString *icon = UIApplication.sharedApplication.alternateIconName;
        resolve(icon ?: @"Default");
    });
}

RCT_EXPORT_METHOD(showSplash:(NSString *)configStr
                  resolve:(RCTPromiseResolveBlock)resolve
                  reject:(RCTPromiseRejectBlock)reject)
{
    resolve(nil);
}

RCT_EXPORT_METHOD(hideSplash:(RCTPromiseResolveBlock)resolve
                  reject:(RCTPromiseRejectBlock)reject)
{
    resolve(nil);
}

#ifdef RCT_NEW_ARCH_ENABLED
- (std::shared_ptr<facebook::react::TurboModule>)getTurboModule:
    (const facebook::react::ObjCTurboModule::InitParams &)params
{
    return std::make_shared<facebook::react::NativeDynamicAppIconSpecJSI>(params);
}
#endif

@end
