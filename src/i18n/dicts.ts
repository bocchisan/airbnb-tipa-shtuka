import common from "./dict/common";
import components from "./dict/components";
import pub from "./dict/public";
import account from "./dict/account";
import money from "./dict/money";

// Все словари по экранам. Новый экран — новый файл в dict/ и строка здесь.
export const dicts = {
  common,
  components,
  public: pub,
  account,
  money,
};
export type Namespace = keyof typeof dicts;
