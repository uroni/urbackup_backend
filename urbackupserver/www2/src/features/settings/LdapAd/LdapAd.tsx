import { useRef, useState } from "react";

import { Banner } from "../../../components/Banner/Banner";
import type { LdapSettingsVals } from "../../../api/urbackupserver";
import { useLdapAd } from "./useLdapAd";
import { FormCard, FormContainer } from "../Form/Form";
import {
  ldapAdFormSchema,
  ldapFields,
  type LdapSettingsKey,
} from "./ldapAdForm";
import { FormSection } from "../Form/FormSection";
import { getInitialFormState } from "../Form/utils";
import { TestLdap } from "./TestLdap";

export function LdapAd() {
  const { settings, handleSubmit, testLogin } = useLdapAd();

  const [initialFormState] = useState(() =>
    getInitialFormState<LdapSettingsKey>(ldapFields, settings),
  );

  const formRef = useRef<HTMLDivElement>(null);

  // Values of the settings form as they would be saved, so they can be tested first
  const getFormSettings = () => {
    const form = formRef.current?.querySelector("form");
    if (!form) return null;

    const entries = {
      // Unchecked checkboxes are not in the form data
      ...Object.fromEntries(ldapFields.map((f) => [f.name, ""])),
      ...Object.fromEntries(new FormData(form)),
    };

    const parsed = ldapAdFormSchema.safeParse(entries);
    return parsed.success ? (parsed.data as LdapSettingsVals) : null;
  };

  return (
    <FormContainer>
      <h1>LDAP/AD</h1>

      <Banner />

      <div ref={formRef}>
        <FormCard>
          <FormSection
            fields={ldapFields}
            schema={ldapAdFormSchema}
            initialFormState={initialFormState}
            onSubmit={handleSubmit}
          />
        </FormCard>
      </div>

      <TestLdap getSettings={getFormSettings} onSubmit={testLogin} />
    </FormContainer>
  );
}
