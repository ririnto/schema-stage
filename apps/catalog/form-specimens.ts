import { parseStageDocument } from "@schema-stage/core";
import type {
  StageDocument,
  StageField,
  StageNode,
  StageProperty
} from "@schema-stage/core";

import { locale } from "./locale.ts";

const labels = {
  en: {
    gallery: "Control states",
    heading: "Form component anatomy",
    instructions:
      "These are live controls. Tab to see focus, enter invalid values and choose Check to see validation and emitted events. Each card has its own form and reset.",
    text: "Text input",
    textarea: "Textarea",
    number: "Number input",
    checkbox: "Checkbox",
    select: "Single select",
    multi: "Multiple choices",
    datetime: "Date and time",
    conditional: "Conditional fields",
    validation: "Validation states",
    empty: "Empty",
    filled: "Filled",
    disabled: "Disabled",
    code: "Project code (required)",
    codeHint: "Use 3–24 letters, digits, underscores or hyphens.",
    placeholder: "Enter a value",
    lockedText: "Not editable",
    disabledHint: "Disabled values are not submitted.",
    description: "Description",
    descriptionHint: "At least 10 characters.",
    descriptionText: "A reusable interactive form.",
    numberHint: "0–1,000 inclusive.",
    updates: "Receive updates",
    accepted: "Accept terms (required)",
    disabledOption: "Unavailable option",
    standard: "Standard",
    advanced: "Advanced",
    pro: "Pro",
    analytics: "Analytics",
    planning: "Planning",
    reporting: "Reporting",
    minimum: "Choose at least two options.",
    dateHint: "UTC date and time.",
    enable: "Enable advanced settings",
    endpoint: "API endpoint",
    endpointHint: "Shown only when advanced settings are enabled.",
    required: "Required value",
    format: "Format example",
    formatHint: "Use an identifier such as alpha-01.",
    range: "Value range",
    rangeHint: "0–100 inclusive.",
    check: "Check",
    reset: "Reset",
    composed: "Live composition",
    composedSchema: "Composed form schema",
    project: "Project request",
    projectName: "Project name",
    projectType: "Type",
    product: "Product",
    research: "Research",
    region: "Region",
    seoul: "Asia (Seoul)",
    global: "Global",
    start: "Start date (UTC)",
    submit: "Submit request",
    composedHint:
      "A separate, interactive form using the same controls and event contract."
  },
  ko: {
    gallery: "입력 상태",
    heading: "폼 컴포넌트 구성",
    instructions:
      "실제 조작 가능한 입력입니다. Tab으로 초점을 이동하고 잘못된 값을 입력한 후 확인을 누르면 검증과 이벤트를 볼 수 있습니다. 각 카드에는 독립적인 폼과 초기화 버튼이 있습니다.",
    text: "텍스트 입력",
    textarea: "여러 줄 텍스트",
    number: "숫자 입력",
    checkbox: "체크박스",
    select: "단일 선택",
    multi: "다중 선택",
    datetime: "날짜 및 시간",
    conditional: "조건부 필드",
    validation: "검증 상태",
    empty: "빈 값",
    filled: "입력된 값",
    disabled: "비활성",
    code: "프로젝트 코드 (필수)",
    codeHint: "영문, 숫자, 밑줄 또는 하이픈 3–24자를 사용하세요.",
    placeholder: "값 입력",
    lockedText: "편집할 수 없음",
    disabledHint: "비활성 값은 제출되지 않습니다.",
    description: "설명",
    descriptionHint: "최소 10자.",
    descriptionText: "재사용 가능한 대화형 폼입니다.",
    numberHint: "0–1,000 범위.",
    updates: "소식 받기",
    accepted: "약관 동의 (필수)",
    disabledOption: "선택할 수 없는 옵션",
    standard: "표준",
    advanced: "고급",
    pro: "프로",
    analytics: "분석",
    planning: "계획",
    reporting: "보고",
    minimum: "두 개 이상의 옵션을 선택하세요.",
    dateHint: "UTC 날짜 및 시간.",
    enable: "고급 설정 사용",
    endpoint: "API 엔드포인트",
    endpointHint: "고급 설정을 사용할 때만 표시됩니다.",
    required: "필수 값",
    format: "형식 예제",
    formatHint: "alpha-01과 같은 식별자를 사용하세요.",
    range: "값 범위",
    rangeHint: "0–100 범위.",
    check: "확인",
    reset: "초기화",
    composed: "실시간 구성 예제",
    composedSchema: "예제 폼 스키마",
    project: "프로젝트 요청",
    projectName: "프로젝트 이름",
    projectType: "유형",
    product: "제품",
    research: "연구",
    region: "지역",
    seoul: "아시아 (서울)",
    global: "글로벌",
    start: "시작 날짜 (UTC)",
    submit: "요청 제출",
    composedHint: "같은 입력과 이벤트 규약을 사용하는 별도의 대화형 폼입니다."
  }
};
export const formMessages = labels[locale];
const m = formMessages;
const field = (name: string): StageField => ({ ref: `#/properties/${name}` });
const conditional = (name: string, source: string): StageField => ({
  ...field(name),
  when: { ref: `#/properties/${source}`, const: true }
});
const card = (id: string, title: string, fields: StageField[]): StageNode => ({
  type: "form",
  id,
  title,
  fields,
  event: "check-control",
  submit: m.check,
  reset: m.reset
});
const schema = (
  properties: Record<string, StageProperty>,
  required: string[]
): StageDocument["schema"] => ({
  $schema: "https://json-schema.org/draft/2020-12/schema",
  type: "object",
  additionalProperties: false,
  properties,
  required
});
const tiers = [
  { const: "standard", title: m.standard },
  { const: "advanced", title: m.advanced },
  { const: "pro", title: m.pro }
];
const topics = [
  { const: "analytics", title: m.analytics },
  { const: "planning", title: m.planning },
  { const: "reporting", title: m.reporting }
];
const identifierPattern = "^[A-Za-z0-9_-]{3,24}$";

export const formGallery = parseStageDocument({
  version: 1,
  id: "form-control-gallery",
  events: ["check-control"],
  schema: schema(
    {
      textEmpty: {
        type: "string",
        title: m.code,
        description: m.codeHint,
        pattern: identifierPattern,
        examples: [m.placeholder]
      },
      textFilled: { type: "string", title: m.filled, default: "Schema Stage" },
      textDisabled: {
        type: "string",
        title: m.disabled,
        description: m.disabledHint,
        default: m.lockedText
      },
      textareaEmpty: {
        type: "string",
        title: m.empty,
        description: m.descriptionHint,
        minLength: 10
      },
      textareaFilled: {
        type: "string",
        title: m.filled,
        default: m.descriptionText
      },
      countEmpty: {
        type: "integer",
        title: m.empty,
        description: m.numberHint,
        minimum: 0,
        maximum: 1000
      },
      countFilled: { type: "number", title: m.filled, default: 42 },
      subscribe: { type: "boolean", title: m.updates, default: false },
      accept: { type: "boolean", title: m.accepted, const: true },
      unavailable: { type: "boolean", title: m.disabledOption, default: true },
      selectEmpty: { type: "string", title: m.empty, oneOf: tiers },
      selectFilled: {
        type: "string",
        title: m.filled,
        oneOf: tiers,
        default: "standard"
      },
      selectDisabled: {
        type: "string",
        title: m.disabled,
        oneOf: tiers,
        default: "advanced"
      },
      topics: {
        type: "array",
        title: m.filled,
        description: m.minimum,
        items: { oneOf: topics },
        uniqueItems: true,
        minItems: 2,
        default: ["analytics", "planning"]
      },
      datetimeEmpty: {
        type: "string",
        title: m.empty,
        description: m.dateHint,
        format: "date-time"
      },
      datetimeFilled: {
        type: "string",
        title: m.filled,
        description: m.dateHint,
        format: "date-time",
        default: "2027-01-05T09:00:00Z"
      },
      advanced: { type: "boolean", title: m.enable, default: false },
      endpoint: {
        type: "string",
        title: m.endpoint,
        description: m.endpointHint,
        default: "https://api.example.test"
      },
      validationRequired: { type: "string", title: m.required, minLength: 1 },
      validationFormat: {
        type: "string",
        title: m.format,
        description: m.formatHint,
        pattern: identifierPattern,
        default: "alpha-01"
      },
      validationRange: {
        type: "number",
        title: m.range,
        description: m.rangeHint,
        minimum: 0,
        maximum: 100,
        default: 10
      }
    },
    [
      "textEmpty",
      "textareaEmpty",
      "countEmpty",
      "accept",
      "topics",
      "endpoint",
      "validationRequired"
    ]
  ),
  data: {},
  layout: [
    {
      type: "group",
      id: "form-anatomy",
      title: m.heading,
      description: m.instructions,
      columns: 3,
      children: [
        card("text-controls", m.text, [
          field("textEmpty"),
          field("textFilled"),
          { ...field("textDisabled"), disabled: true }
        ]),
        card("textarea-controls", m.textarea, [
          { ...field("textareaEmpty"), multiline: true },
          { ...field("textareaFilled"), multiline: true }
        ]),
        card("number-controls", m.number, [
          field("countEmpty"),
          field("countFilled")
        ]),
        card("checkbox-controls", m.checkbox, [
          field("subscribe"),
          field("accept"),
          { ...field("unavailable"), disabled: true }
        ]),
        card("select-controls", m.select, [
          field("selectEmpty"),
          field("selectFilled"),
          { ...field("selectDisabled"), disabled: true }
        ]),
        card("multi-controls", m.multi, [field("topics")]),
        card("datetime-controls", m.datetime, [
          field("datetimeEmpty"),
          field("datetimeFilled")
        ]),
        card("conditional-controls", m.conditional, [
          field("advanced"),
          conditional("endpoint", "advanced")
        ]),
        card("validation-controls", m.validation, [
          field("validationRequired"),
          field("validationFormat"),
          field("validationRange")
        ])
      ]
    }
  ]
});

export const composedForm = parseStageDocument({
  version: 1,
  id: "composed-project-form",
  events: ["request-project"],
  schema: schema(
    {
      name: {
        type: "string",
        title: m.projectName,
        minLength: 1,
        default: "Schema Stage Demo"
      },
      type: {
        type: "string",
        title: m.projectType,
        oneOf: [
          { const: "product", title: m.product },
          { const: "research", title: m.research }
        ],
        default: "product"
      },
      description: {
        type: "string",
        title: m.description,
        default: m.descriptionText
      },
      advanced: { type: "boolean", title: m.enable, default: false },
      region: {
        type: "string",
        title: m.region,
        oneOf: [
          { const: "seoul", title: m.seoul },
          { const: "global", title: m.global }
        ],
        default: "seoul"
      },
      start: {
        type: "string",
        title: m.start,
        format: "date-time",
        default: "2027-01-05T09:00:00Z"
      }
    },
    ["name", "type", "region", "start"]
  ),
  data: {},
  layout: [
    {
      type: "form",
      id: "project-request",
      title: m.project,
      event: "request-project",
      submit: m.submit,
      reset: m.reset,
      fields: [
        field("name"),
        field("type"),
        { ...field("description"), multiline: true },
        field("advanced"),
        conditional("region", "advanced"),
        conditional("start", "advanced")
      ]
    }
  ]
});
