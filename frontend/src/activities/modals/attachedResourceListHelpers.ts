export interface BaseAttachedItem {
  id: string;
  name: string;
}

/**
 * Builds the tooltip/title strings for the edit and delete actions of an attached
 * resource row, preferring the resource type name when it is available and
 * falling back to the item name.
 *
 * @param item - Attached resource entry used as the fallback label for the actions.
 * @param itemTypeName - Optional human-readable resource type (for example "Secret").
 * @returns An object with `editTitle` and `deleteTitle` strings for the row actions.
 */
export const getItemActionTitles = (item: BaseAttachedItem, itemTypeName?: string) => {
  const editTitle = itemTypeName ? `Edit ${itemTypeName}` : `Edit ${item.name}`;
  const deleteTitle = itemTypeName ? `Delete ${itemTypeName}` : `Delete ${item.name}`;
  return { editTitle, deleteTitle };
};
