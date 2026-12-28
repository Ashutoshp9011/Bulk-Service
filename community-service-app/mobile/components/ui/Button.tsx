
import { cn } from '../../utils/cn';
import { TouchableOpacity, Text, ActivityIndicator, StyleProp, TextStyle } from 'react-native';

interface ButtonProps {
  onPress: () => void;
  title: string;
  variant?: 'primary' | 'secondary' | 'outline' | 'text';
  isLoading?: boolean;
  disabled?: boolean;
  className?: string;
  textStyle?: StyleProp<TextStyle>;
}

export function Button({
  onPress,
  title,
  variant = 'primary',
  isLoading,
  disabled,
  className,
  textStyle
}: ButtonProps) {
  const baseClasses = "flex-row items-center justify-center rounded-xl py-3.5 px-6";

  const variants = {
    primary: "bg-brand active:bg-brandPressed",
    secondary: "bg-surface border border-border",
    outline: "bg-transparent border border-brand",
    text: "bg-transparent active:bg-gray-100"
  };

  const textVariants = {
    primary: "text-white font-semibold text-base",
    secondary: "text-primaryText font-medium text-base",
    outline: "text-brand font-semibold text-base",
    text: "text-brand font-medium text-base"
  };

  const isDisabled = disabled || isLoading;

  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={isDisabled}
      activeOpacity={0.8}
      className={cn(
        baseClasses,
        variants[variant],
        isDisabled && "opacity-50",
        className
      )}
    >
      {isLoading ? (
        <ActivityIndicator color={variant === 'primary' ? 'white' : '#182B3A'} />
      ) : (
        <Text className={cn(textVariants[variant])} style={textStyle}>{title}</Text>
      )}
    </TouchableOpacity>
  );
}
