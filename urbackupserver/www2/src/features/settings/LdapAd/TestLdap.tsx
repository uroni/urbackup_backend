import { useState } from "react";
import { Button, Field, Input } from "@fluentui/react-components";

import type {
  LdapSettingsVals,
  LdapTestResult,
} from "../../../api/urbackupserver";
import { Message } from "../../../components/Banner/messageStore";
import { SingleBanner } from "../../../components/Banner/Banner";
import { FormCard } from "../Form/Form";
import styles from "./TestLdap.module.css";

export function TestLdap({
  getSettings,
  onSubmit,
}: {
  // Current (possibly unsaved) values of the LDAP settings form, null if invalid
  getSettings: () => LdapSettingsVals | null;
  onSubmit: (
    settings: LdapSettingsVals,
    testusername: string,
    testpassword: string,
    mutationOptions: {
      onError: (e: Error) => void;
      onSuccess: (data: LdapTestResult) => void;
    },
  ) => void;
}) {
  const [feedback, setFeedback] = useState<Omit<Message, "id"> | null>(null);
  const [validationMessage, setValidationMessage] = useState("");

  const handleSubmit = (ev: React.FormEvent<HTMLFormElement>) => {
    ev.preventDefault();

    const formData = new FormData(ev.currentTarget);
    const testusername = String(formData.get("testusername") ?? "");
    const testpassword = String(formData.get("testpassword") ?? "");

    if (!testusername) {
      setValidationMessage("Please enter a user name to test the login");
      return;
    }
    setValidationMessage("");

    const settings = getSettings();
    if (!settings) {
      setFeedback({
        intent: "error",
        text: "Please correct the LDAP/AD settings above first.",
      });
      return;
    }

    onSubmit(settings, testusername, testpassword, {
      onError: (e) => {
        setFeedback({
          intent: "error",
          text: e.message,
          title: "LDAP/AD test login failed.",
        });
      },
      onSuccess: (data: LdapTestResult) => {
        if (data?.ldap_test !== "ok") {
          setFeedback({
            intent: "error",
            text: data?.ldap_test ?? "unknown",
            title: "LDAP/AD test login failed.",
          });
          return;
        }
        setFeedback({
          intent: "success",
          text: `The user gets these rights: ${data.ldap_rights ?? ""}`,
          title: "LDAP/AD test login successful.",
        });
      },
    });
  };

  return (
    <section className="flow">
      {feedback && (
        <SingleBanner message={feedback} onClick={() => setFeedback(null)} />
      )}
      <FormCard>
        <div className="flow flow-xs">
          <p>
            Test a login with the settings above. They are not saved by the
            test.
          </p>
          <form className={styles["test-login"]} onSubmit={handleSubmit}>
            <Field
              label="User name"
              {...(validationMessage && {
                validationState: "error",
                validationMessage,
              })}
            >
              <Input name="testusername" autoComplete="off" />
            </Field>
            <Field label="Password">
              <Input
                name="testpassword"
                type="password"
                autoComplete="new-password"
              />
            </Field>
            <Button type="submit">Test login</Button>
          </form>
        </div>
      </FormCard>
    </section>
  );
}
