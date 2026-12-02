import React, { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  BackHandler,
  Dimensions,
  Easing,
  Image,
  StyleSheet,
  Text,
} from 'react-native';
import { SplashConfig } from '../types';

interface DynamicSplashScreenProps {
  config: SplashConfig;
  onAnimationComplete?: () => void;
  visible: boolean;
}

const AnimatedView = Animated.View as any;
const RNImage = Image as any;
const RNText = Text as any;

export const DynamicSplashScreen: React.FC<DynamicSplashScreenProps> = ({
  config,
  onAnimationComplete,
  visible,
}) => {
  const opacity = useRef(new Animated.Value(1)).current;
  const scale = useRef(new Animated.Value(1)).current;
  const translateY = useRef(new Animated.Value(0)).current;
  const [hidden, setHidden] = useState(!visible);
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (mounted) {
          setReduceMotion(enabled);
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!visible) {
      return undefined;
    }
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => subscription.remove();
  }, [visible]);

  useEffect(() => {
    if (!visible) {
      const animationType = reduceMotion ? 'none' : config.animation ?? 'fade';

      if (animationType === 'none') {
        opacity.setValue(0);
        setHidden(true);
        onAnimationComplete?.();
        return undefined;
      }

      const screenHeight = Dimensions.get('window').height || 800;
      const animations: Animated.CompositeAnimation[] = [
        Animated.timing(opacity, {
          toValue: 0,
          duration: 450,
          useNativeDriver: true,
          easing: Easing.inOut(Easing.ease),
        }),
      ];

      if (animationType === 'scale') {
        animations.push(
          Animated.timing(scale, {
            toValue: 1.15,
            duration: 450,
            useNativeDriver: true,
            easing: Easing.out(Easing.ease),
          })
        );
      } else if (animationType === 'slide') {
        animations.push(
          Animated.timing(translateY, {
            toValue: -screenHeight,
            duration: 450,
            useNativeDriver: true,
            easing: Easing.in(Easing.cubic),
          })
        );
      }

      const composite = Animated.parallel(animations);
      composite.start(({ finished }) => {
        if (finished) {
          setHidden(true);
          onAnimationComplete?.();
        }
      });

      return () => {
        composite.stop();
      };
    }

    opacity.setValue(1);
    scale.setValue(1);
    translateY.setValue(0);
    setHidden(false);
    return undefined;
  }, [visible, config.animation, reduceMotion, opacity, scale, translateY, onAnimationComplete]);

  if (hidden) {
    return null;
  }

  return (
    <AnimatedView
      style={[
        StyleSheet.absoluteFill,
        styles.container,
        {
          backgroundColor: config.background || '#ffffff',
          opacity,
          transform: [{ translateY }],
        },
      ]}
      pointerEvents={visible ? 'auto' : 'none'}
      accessibilityViewIsModal={visible}
    >
      <AnimatedView style={[styles.content, { transform: [{ scale }] }]}>
        {config.logo && (
          <RNImage
            source={typeof config.logo === 'string' ? { uri: config.logo } : config.logo}
            style={styles.logo}
            resizeMode="contain"
          />
        )}
        {config.title && (
          <RNText style={[styles.title, config.darkMode && styles.textDark]}>
            {config.title}
          </RNText>
        )}
        {config.subtitle && (
          <RNText style={[styles.subtitle, config.darkMode && styles.textDark]}>
            {config.subtitle}
          </RNText>
        )}
      </AnimatedView>
    </AnimatedView>
  );
};

const styles = StyleSheet.create({
  container: {
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 99999,
  },
  content: {
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  logo: {
    width: 150,
    height: 150,
    marginBottom: 20,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#000000',
    marginBottom: 8,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 16,
    color: '#666666',
    textAlign: 'center',
  },
  textDark: {
    color: '#ffffff',
  },
});
