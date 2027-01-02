#import <React/RCTBridgeModule.h>

@interface StepCounter : NSObject <RCTBridgeModule>
@end

@implementation StepCounter

RCT_EXPORT_MODULE()

RCT_EXPORT_METHOD(today:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject) {
  resolve(@4210);
}

@end
