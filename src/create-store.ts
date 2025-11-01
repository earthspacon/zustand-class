import { StoreApi, create } from 'zustand';
import { devtools, subscribeWithSelector } from 'zustand/middleware';
import { shallow } from 'zustand/shallow';

export type SetState<T extends object> = StoreApi<T>['setState'];
export type GetState<T extends object> = StoreApi<T>['getState'];

type StoreActionsParams<Store extends object> = {
  set: SetState<Store>;
  get: GetState<Store>;
  reset: () => void;
};

export abstract class StoreActions<Store extends object> {
  get: GetState<Store>;
  set: SetState<Store>;
  reset: () => void;

  constructor({ set, get, reset }: StoreActionsParams<Store>) {
    this.set = set;
    this.get = get;
    this.reset = reset;

    // Bind all methods of all subclasses to this
    Object.getOwnPropertyNames(Object.getPrototypeOf(this)).forEach((key) => {
      if (key !== 'constructor') {
        this[key] = this[key].bind(this);
      }
    });
  }
}

export const createStore = <
  Store extends object,
  ActionsClass extends StoreActions<Store>,
>({
  initialState,
  actionsClass,
}: {
  initialState: Store;
  actionsClass: {
    new ({ set, get, reset }: StoreActionsParams<Store>): ActionsClass;
  };
}) => {
  type StoreWithActions = Store & ActionsClass & { actions: ActionsClass };

  const useStore = create<StoreWithActions>()(
    devtools(
      subscribeWithSelector((set, get) => {
        const reset = () => set(initialState);
        const actions = new actionsClass({ set, get, reset });
        const store = { ...initialState, ...actions };
        const storeWithActions = { ...store, actions };
        return storeWithActions;
      }),
    ),
  );

  function useStoreWithKeys<Keys extends keyof StoreWithActions>(
    selector: Keys[],
    equalityFn?: (
      a: Pick<StoreWithActions, Keys>,
      b: Pick<StoreWithActions, Keys>,
    ) => boolean,
  ): Pick<StoreWithActions, Keys>;

  function useStoreWithKeys<U>(
    selector: (state: StoreWithActions) => U,
    equalityFn?: (a: U, b: U) => boolean,
  ): U;

  function useStoreWithKeys(): StoreWithActions;

  function useStoreWithKeys<Keys extends keyof StoreWithActions, U>(
    selector?: Keys[] | ((state: StoreWithActions) => U),
    equalityFn?: (
      a: U | Pick<StoreWithActions, Keys>,
      b: U | Pick<StoreWithActions, Keys>,
    ) => boolean,
  ) {
    type UseStoreParams = Parameters<typeof useStore>;

    const getUseStoreParams = (): UseStoreParams => {
      if (Array.isArray(selector)) {
        return [
          (state) => {
            return selector.reduce(
              (acc, key) => ({ ...acc, ...{ [key]: state[key] } }),
              {} as Pick<StoreWithActions, Keys>,
            );
          },
          (equalityFn as unknown as UseStoreParams[1]) ?? shallow,
        ];
      } else if (selector !== undefined) {
        return [
          selector,
          (equalityFn as unknown as UseStoreParams[1]) ?? shallow,
        ];
      } else {
        return [(state) => state];
      }
    };

    return useStore(...getUseStoreParams());
  }

  const api = {
    ...useStore,
    actions: useStore.getState().actions,
  };
  const useBoundStore = Object.assign(useStoreWithKeys, api);

  return useBoundStore;
};
