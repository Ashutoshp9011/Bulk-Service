import { View, ViewProps } from 'react-native';
import { cn } from '../../utils/cn';

interface CardProps extends ViewProps {
  className?: string;
  elevated?: boolean;
}

export function Card({ className, elevated = true, children, ...props }: CardProps) {
  return (
    <View 
      className={cn(
        "bg-surface rounded-2xl border border-border p-4",
        elevated && "shadow-sm",
        className
      )}
      {...props}
    >
      {children}
    </View>
  );
}
