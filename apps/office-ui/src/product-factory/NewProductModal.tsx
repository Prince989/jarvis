import { useState, type ReactElement } from 'react';
import { PRODUCT_FACTORY_STAGES, type CreateProductRunRequest, type ExecutionModelTier } from '@jarvis/shared';
import {
  buildProductRequest,
  presetProduct,
  productDraftErrors,
  setStageModel,
  stageModelChoices,
  suggestProjectId,
  type ProductDraft,
} from './pf-draft.js';

export function NewProductModal(props: {
  readonly onClose: () => void;
  readonly onCreate: (request: CreateProductRunRequest) => Promise<void>;
  readonly serverError?: string;
  readonly busy: boolean;
}): ReactElement {
  const [draft, setDraft] = useState<ProductDraft>(presetProduct());
  const [errors, setErrors] = useState<readonly string[]>([]);
  const [slugTouched, setSlugTouched] = useState(false);

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-label="New product">
      <form
        className="modal-card"
        onSubmit={(event) => {
          event.preventDefault();
          const found = productDraftErrors(draft);
          setErrors(found);
          if (found.length > 0) return;
          void props.onCreate(buildProductRequest(draft));
        }}
      >
        <h2>New product</h2>
        <label>
          Product name
          <input
            dir="auto"
            value={draft.productName}
            onChange={(event) => {
              const productName = event.target.value;
              const projectId = slugTouched ? draft.projectId : suggestProjectId(productName);
              setDraft({ ...draft, productName, projectId });
            }}
            required
          />
        </label>
        <label>
          Project id
          <input
            value={draft.projectId}
            onChange={(event) => {
              setSlugTouched(true);
              setDraft({ ...draft, projectId: event.target.value });
            }}
            required
          />
        </label>
        <label>
          Idea brief
          <textarea dir="auto" value={draft.ideaBrief} onChange={(event) => setDraft({ ...draft, ideaBrief: event.target.value })} required />
        </label>
        {PRODUCT_FACTORY_STAGES.map((stage) => (
          <label key={stage}>
            {stage}
            <select value={draft.stageModels[stage]} onChange={(event) => setDraft(setStageModel(draft, stage, asModel(event.target.value)))}>
              {stageModelChoices().map((model) => (
                <option key={model} value={model}>{model}</option>
              ))}
            </select>
          </label>
        ))}
        {errors.map((item) => (
          <p key={item} className="error">{item}</p>
        ))}
        {props.serverError !== undefined && props.serverError !== '' ? <p className="error">{props.serverError}</p> : null}
        <div className="actions">
          <button type="button" onClick={props.onClose}>Cancel</button>
          <button className="primary" type="submit" disabled={props.busy}>Create product</button>
        </div>
      </form>
    </div>
  );
}

function asModel(value: string): ExecutionModelTier {
  if (value === 'hydrogen-high' || value === 'argon' || value === 'flash') return value;
  return 'argon';
}
