import { TouchableOpacity, Text, ActivityIndicator } from 'react-native';
import { cn } from '../../utils/cn';

interface ButtonProps {
  onPress: () => void;
  title: string;
  variant?: 'primary' | 'secondary' | 'text';
  isLoading?: boolean;
  disabled?: boolean;
  className?: string;
}

export function Button({ 
  onPress, 
  title, 
  variant = 'primary', 
  isLoading, 
  disabled, 
  className 
}: ButtonProps) {
  const baseClasses = "flex-row items-center justify-center rounded-xl py-3.5 px-6";
  
  const variants = {
    primary: "bg-brand active:bg-brandPressed",
    secondary: "bg-surface border border-border",
    text: "bg-transparent active:bg-gray-100"
  };

  const textVariants = {
    primary: "text-white font-semibold text-base",
    secondary: "text-primaryText font-medium text-base",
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
        <Text className={cn(textVariants[variant])}>{title}</Text>
      )}
    </TouchableOpacity>
  );
}
