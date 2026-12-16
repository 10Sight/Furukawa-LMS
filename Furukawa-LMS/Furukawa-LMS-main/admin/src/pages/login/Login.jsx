import React, { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Loader2, ArrowRight } from 'lucide-react';
import { useDispatch, useSelector } from 'react-redux';
import { login } from "@/context/state/slices/AuthSlice.js";
import useTranslate from "@/hooks/useTranslate.js";
import { Button } from "@/components/common/ui/button.jsx";
import GatewayLayout from "@/components/gateway/GatewayLayout.jsx";
import LiveClock from "@/components/gateway/LiveClock.jsx";
import TitleBlock from "@/components/gateway/TitleBlock.jsx";
import "./login.css";
import AuthCard from "./components/AuthCard.jsx";
import AuthField from "./components/AuthField.jsx";
import PasswordField from "./components/PasswordField.jsx";
import FormAlert from "./components/FormAlert.jsx";
import GatewayIntro from "./components/GatewayIntro.jsx";
import PortalTags from "./components/PortalTags.jsx";
import HarnessWires from "./components/HarnessWires.jsx";

// Messages are translation keys (constants/localization/translations.js), translated when rendered.
const loginSchema = z.object({
  userName: z
    .string()
    .min(1, 'login.usernameRequired')
    .min(3, 'login.usernameMin'),
  password: z
    .string()
    .min(1, 'login.passwordRequired')
    .min(6, 'login.passwordMin')
});

const Login = () => {
  const dispatch = useDispatch();
  const { t, language } = useTranslate();

  const { isLoading } = useSelector((state) => state.auth);
  // null | { key } for our own copy | { text } for a server message
  const [serverError, setServerError] = useState(null);

  // Harness drawing: wires run from each portal tag to a connector pin on the card.
  const [stageEl, setStageEl] = useState(null);
  const tagRefs = useRef([]);
  const pinRefs = useRef([]);
  // Drives the wires: a pulse while the form is in use, red flicker on errors.
  const [formFocused, setFormFocused] = useState(false);
  const [typing, setTyping] = useState(false);
  const [faultKey, setFaultKey] = useState(0);
  const [succeeded, setSucceeded] = useState(false);
  const [activePortal, setActivePortal] = useState(null);
  const typingTimer = useRef();

  const {
    register,
    handleSubmit,
    setFocus,
    formState: { errors }
  } = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      userName: '',
      password: ''
    }
  });

  // Autofocus on desktop only, so phones don't pop the keyboard over the page.
  useEffect(() => {
    if (window.matchMedia?.('(min-width: 1024px)').matches) setFocus('userName');
  }, [setFocus]);

  useEffect(() => () => clearTimeout(typingTimer.current), []);

  const clearServerError = () => setServerError(null);
  const flagFault = () => setFaultKey((k) => k + 1);

  const onFormInput = () => {
    setTyping(true);
    clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => setTyping(false), 650);
  };

  const onFormBlur = (e) => {
    if (!e.currentTarget.contains(e.relatedTarget)) setFormFocused(false);
  };

  let signal = 'idle';
  if (succeeded) signal = 'success';
  else if (isLoading) signal = 'sending';
  else if (typing) signal = 'typing';
  else if (formFocused) signal = 'focus';

  const onSubmit = async (data) => {
    const loginData = {
      userName: data.userName.trim().toLowerCase(),
      password: data.password
    };
    setServerError(null);
    try {
      await dispatch(login(loginData)).unwrap();
      setSucceeded(true);
    } catch (err) {
      flagFault();
      setServerError(typeof err === 'string' && err ? { text: err } : { key: 'login.fallbackError' });
    }
  };

  const fieldError = (error) => (error?.message ? t(error.message) : undefined);

  return (
    <GatewayLayout>
      <div
        ref={setStageEl}
        className="auth-stage relative mx-auto grid w-full max-w-[1360px] flex-1 grid-cols-1 gap-y-8 px-5 py-8 sm:px-8 lg:grid-cols-[minmax(0,1fr)_minmax(360px,440px)] lg:grid-rows-[auto_1fr] lg:gap-x-20 lg:gap-y-10 lg:px-10 lg:py-10 xl:gap-x-28"
      >
        <div className="auth-rise relative z-10 order-1 lg:order-none lg:col-start-1 lg:row-start-1">
          <GatewayIntro />
        </div>

        <div className="relative z-10 order-3 lg:order-none lg:col-start-1 lg:row-start-2 lg:flex lg:items-end lg:justify-between lg:gap-8 lg:self-end">
          <PortalTags
            tagRefs={tagRefs}
            label={t('login.portalsLabel')}
            activeIndex={activePortal}
            onActiveChange={setActivePortal}
          />
          <div className="hidden xl:block">
            <TitleBlock title={t('login.eyebrow')} number="FME-DG-001" sheet="1 / 2" />
          </div>
        </div>

        <div className="auth-rise relative z-10 order-2 flex flex-col lg:order-none lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:justify-center">
          <div className="auth-clock mb-3.5">
            <LiveClock language={language} />
          </div>

          <AuthCard label={t('login.signIn')} pinRefs={pinRefs} live={signal === 'sending' || signal === 'success'}>
            <h1 className="text-[26px] font-semibold leading-tight tracking-[-0.02em] text-auth-fg sm:text-[28px]">
              {t('login.signIn')}
            </h1>
            <p className="mt-1.5 text-sm leading-normal text-auth-muted">
              {t('login.subtitle')}
            </p>

            {serverError && (
              <div className="mt-5">
                <FormAlert title={t('login.signInFailed')}>
                  {serverError.text ?? t(serverError.key)}
                </FormAlert>
              </div>
            )}

            <form
              onSubmit={handleSubmit(onSubmit, flagFault)}
              onFocus={() => setFormFocused(true)}
              onBlur={onFormBlur}
              onInput={onFormInput}
              noValidate
              aria-busy={isLoading}
              className="mt-6"
            >
              <div className="space-y-5">
                <AuthField
                  id="userName"
                  label={t('login.username')}
                  type="text"
                  placeholder={t('login.usernamePlaceholder')}
                  autoComplete="username"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  readOnly={isLoading}
                  error={fieldError(errors.userName)}
                  {...register('userName', { onChange: clearServerError })}
                />

                <PasswordField
                  id="password"
                  label={t('login.password')}
                  placeholder={t('login.passwordPlaceholder')}
                  capsLockText={t('login.capsLock')}
                  showLabel={t('login.showPassword')}
                  hideLabel={t('login.hidePassword')}
                  readOnly={isLoading}
                  error={fieldError(errors.password)}
                  {...register('password', { onChange: clearServerError })}
                />
              </div>

              <Button
                type="submit"
                variant="brand"
                disabled={isLoading}
                className="mt-7 h-12 w-full cursor-pointer justify-between rounded-none border-[1.5px] border-auth-ink px-[18px] text-[15px] font-semibold shadow-none disabled:opacity-70"
              >
                {isLoading ? (
                  <>
                    <span>{t('login.signingIn')}</span>
                    <Loader2 aria-hidden="true" className="size-[17px] animate-spin" />
                  </>
                ) : (
                  <>
                    <span>{t('login.signIn')}</span>
                    <ArrowRight aria-hidden="true" className="size-[17px]" />
                  </>
                )}
              </Button>
            </form>

            <p className="mt-6 border-t border-dashed border-auth-rule pt-4 text-[12.5px] leading-normal text-auth-muted">
              {t('login.supportBefore')}
              <span className="font-semibold text-auth-fg">FME IT Support</span>
              {t('login.supportAfter')}
            </p>
          </AuthCard>
        </div>

        {/* Rendered last so the tag and pin refs above are attached when it measures. */}
        <HarnessWires
          stage={stageEl}
          sourceRefs={tagRefs}
          pinRefs={pinRefs}
          watch={language}
          signal={signal}
          faultKey={faultKey}
          active={activePortal}
        />
      </div>
    </GatewayLayout>
  );
};

export default Login;
