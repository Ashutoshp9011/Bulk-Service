import { View } from 'react-native';
import { Text } from './Text';
import { cn } from '../../utils/cn';

interface StatusPillProps {
  status: string;
  variant?: 'default' | 'success' | 'warning' | 'error' | 'brand';
  className?: string;
}

export function StatusPill({ status, variant = 'default', className }:
  StatusPillProps) {

  const containerVariants = {
    default: "bg-gray-100",
    success: "bg-green-100",
    warning: "bg-amber-100",
    error: "bg-red-100",
    brand: "bg-brand/10"
  };

  const textVariants = {
    default: "text-gray-700",
    success: "text-positive",
    warning: "text-warning",
    error: "text-error",
    brand: "text-brand"
  };

  return (
    <View className={cn("px-3 py-1 rounded-full self-start", containerVariants[variant], className)}>
      <Text variant="caption" weight="medium" className={textVariants[variant]}>
        {status}
      </Text>
    </View>
  );
}
