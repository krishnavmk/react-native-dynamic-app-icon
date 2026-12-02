#import <React/RCTBridgeModule.h>

#ifdef RCT_NEW_ARCH_ENABLED
#import <RNDynamicAppIconSpec/RNDynamicAppIconSpec.h>

@interface DynamicAppIcon : NSObject <NativeDynamicAppIconSpec>
@end
#else
@interface DynamicAppIcon : NSObject <RCTBridgeModule>
@end
#endif
