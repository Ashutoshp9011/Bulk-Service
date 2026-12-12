import { Text as RNText, TextProps as RNTextProps } from 'react-native';
import { cn } from '../../utils/cn';

interface TextProps extends RNTextProps {
  variant?: 'h1' | 'h2' | 'h3' | 'body' | 'subtext' | 'caption';
  className?: string;
  weight?: 'normal' | 'medium' | 'semibold' | 'bold';
}

export function Text({ 
  variant = 'body', 
  weight = 'normal', 
  className, 
  children, 
  ...props 
}: TextProps) {
  
  const variants = {
    h1: "text-[28px] text-primaryText",
    h2: "text-[24px] text-primaryText",
    h3: "text-[18px] text-primaryText",
    body: "text-[16px] text-primaryText",
    subtext: "text-[14px] text-secondaryText",
    caption: "text-[12px] text-secondaryText",
  };

  const weights = {
    normal: "font-normal",
    medium: "font-medium",
    semibold: "font-semibold",
    bold: "font-bold",
  };

  return (
    <RNText 
      className={cn(variants[variant], weights[weight], className)}
      {...props}
    >
      {children}
    </RNText>
  );
}
